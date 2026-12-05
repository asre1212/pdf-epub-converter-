import { Inflate, strFromU8 } from 'fflate';
import { crcUpdate } from './blob-zip.js';
import { MiB, checkInput, checkAbort, yieldTask } from './limits.js';
const fail = message => { throw new Error(message); };
const MAX_ENTRY = 64 * MiB, MAX_EXPANDED = 1024 * MiB, MAX_DIRECTORY = 2 * MiB;
// Read only the small tail and central directory. Resources are opened on demand.
export async function openEpub(file, signal) {
  checkInput(file); checkAbort(signal);
  const tailStart = Math.max(0, file.size - 65557), tail = new Uint8Array(await file.slice(tailStart).arrayBuffer());
  const v = new DataView(tail.buffer); let end = -1;
  for (let i = tail.length - 22; i >= 0; i--) if (v.getUint32(i, true) === 0x06054b50 && i + 22 + v.getUint16(i + 20, true) === tail.length) { end = i; break; }
  if (end < 0) fail('This EPUB is incomplete or has an invalid ZIP archive.');
  const count = v.getUint16(end + 10, true), start = v.getUint32(end + 16, true), size = v.getUint32(end + 12, true);
  if (v.getUint16(end + 4, true) || v.getUint16(end + 6, true) || v.getUint16(end + 8, true) !== count || count === 65535 || !count || start + size !== tailStart + end) fail('This EPUB uses an unsupported or oversized ZIP archive.');
  if (size > MAX_DIRECTORY) fail('The EPUB central directory exceeds the 2 MB structural-byte limit. Split or simplify the archive.');
  const directory = new Uint8Array(await file.slice(start, start + size).arrayBuffer()), d = new DataView(directory.buffer);
  const entries = new Map(); let p = 0, total = 0;
  for (let i = 0; i < count; i++) {
    checkAbort(signal);
    if (p + 46 > size || d.getUint32(p, true) !== 0x02014b50) fail('Invalid EPUB archive directory.');
    const flags = d.getUint16(p + 8, true), method = d.getUint16(p + 10, true), crc = d.getUint32(p + 16, true), packed = d.getUint32(p + 20, true), length = d.getUint32(p + 24, true), nl = d.getUint16(p + 28, true), xl = d.getUint16(p + 30, true), cl = d.getUint16(p + 32, true), local = d.getUint32(p + 42, true);
    if (p + 46 + nl + xl + cl > size || local + 30 > start || d.getUint16(p + 34, true)) fail('Invalid EPUB archive entry.');
    const name = strFromU8(directory.subarray(p + 46, p + 46 + nl));
    if (!name || name.length > 500 || name.includes('\\') || name.startsWith('/') || name.split('/').some(s => s === '..' || s === '.') || /[\x00-\x1f]/.test(name) || entries.has(name)) fail('Unsafe or duplicate paths in EPUB archive.');
    if (flags & 0x41) fail('This EPUB archive is encrypted. DRM and password protection aren’t supported.');
    if (![0, 8].includes(method) || length > MAX_ENTRY || packed > MAX_ENTRY || (method === 0 && length !== packed) || (length > MiB && length > Math.max(1, packed) * 250)) fail('An EPUB entry exceeds safe decompression limits (64 MB per entry, 250:1 expansion).');
    total += length; if (total > MAX_EXPANDED) fail('This EPUB expands beyond the separate 1 GB archive safety limit. Split the book first.');
    entries.set(name, { flags, method, crc, packed, length, local }); p += 46 + nl + xl + cl;
  }
  if (p !== size) fail('Invalid EPUB archive directory length.');
  const ordered = [...entries.values()].sort((a, b) => a.local - b.local);
  for (let i = 0; i < ordered.length; i++) {
    const e = ordered[i]; e.end = ordered[i + 1]?.local ?? start;
    if (e.local + 30 + e.packed > e.end) fail('Overlapping EPUB archive entries.');
  }
  async function readBlob(name, limit = MAX_ENTRY) {
    checkAbort(signal); const e = entries.get(name);
    if (!e) fail('Missing EPUB file: ' + name);
    if (e.length > limit) fail('An EPUB text file exceeds the 2 MB safety limit.');
    const header = new DataView(await file.slice(e.local, e.local + 30).arrayBuffer());
    if (header.getUint32(0, true) !== 0x04034b50 || header.getUint16(6, true) !== e.flags || header.getUint16(8, true) !== e.method) fail('Inconsistent EPUB archive headers.');
    const nl = header.getUint16(26, true), xl = header.getUint16(28, true), begin = e.local + 30 + nl + xl;
    if (nl > 2000 || begin + e.packed > e.end || strFromU8(new Uint8Array(await file.slice(e.local + 30, e.local + 30 + nl).arrayBuffer())) !== name) fail('Invalid EPUB archive data.');
    if (!(e.flags & 8) && (header.getUint32(14, true) !== e.crc || header.getUint32(18, true) !== e.packed || header.getUint32(22, true) !== e.length)) fail('Inconsistent EPUB archive sizes or checksum.');
    let crc = 0xffffffff, produced = 0; const parts = [];
    const ondata = chunk => {
      produced += chunk.length;
      if (produced > e.length || produced > limit) fail('An EPUB entry expands beyond its declared safety limit.');
      crc = crcUpdate(crc, chunk);
      if (e.method === 8 && chunk.length) parts.push(new Blob([chunk]));
    };
    const inflate = e.method === 8 ? new Inflate(ondata) : null;
    const step = inflate ? 16 * 1024 : 256 * 1024;
    for (let position = 0; position < e.packed; position += step) {
      checkAbort(signal); const chunk = new Uint8Array(await file.slice(begin + position, begin + Math.min(e.packed, position + step)).arrayBuffer());
      if (inflate) inflate.push(chunk, position + step >= e.packed); else ondata(chunk);
      if (position && position % MiB === 0) await yieldTask();
    }
    if (!e.packed && inflate) inflate.push(new Uint8Array(), true);
    if (produced !== e.length || ((crc ^ 0xffffffff) >>> 0) !== e.crc) fail('The EPUB archive is damaged (checksum mismatch).');
    checkAbort(signal);
    return inflate ? new Blob(parts) : file.slice(begin, begin + e.length);
  }
  return { entries, readBlob, async readText(name) { return await (await readBlob(name, 2 * MiB)).text(); } };
}
