import { strToU8 } from 'fflate';
import { MAX_OUTPUT, checkAbort, yieldTask } from './limits.js';
const crcTable = Uint32Array.from({ length: 256 }, (_, i) => {
  let c = i;
  for (let j = 0; j < 8; j++) c = (c >>> 1) ^ (c & 1 ? 0xedb88320 : 0);
  return c >>> 0;
});
export function crcUpdate(crc, bytes) {
  for (let i = 0; i < bytes.length; i++) crc = crcTable[(crc ^ bytes[i]) & 255] ^ (crc >>> 8);
  return crc >>> 0;
}
// Store already-compressed page images in Blob parts, without a contiguous final ZIP buffer.
export class BlobZip {
  constructor(signal) { this.signal = signal; this.parts = []; this.directory = []; this.offset = 0; this.directoryBytes = 0; }
  async add(name, value) {
    checkAbort(this.signal);
    if (this.directory.length >= 65534) throw new Error('The EPUB reaches the ZIP32 archive entry limit (65,534 files). Split this PDF first.');
    const filename = strToU8(name);
    const blob = value instanceof Blob ? value : new Blob([typeof value === 'string' ? strToU8(value) : value]);
    if (this.offset + 30 + filename.length + blob.size + this.directoryBytes + 46 + filename.length + 22 > MAX_OUTPUT) throw new Error('The converted EPUB exceeds the separate 256 MB output safety limit. Split this PDF first.');
    let crc = 0xffffffff;
    for (let p = 0; p < blob.size; p += 256 * 1024) {
      checkAbort(this.signal);
      crc = crcUpdate(crc, new Uint8Array(await blob.slice(p, p + 256 * 1024).arrayBuffer()));
      if (p && p % (4 * 1024 * 1024) === 0) await yieldTask();
    }
    crc = (crc ^ 0xffffffff) >>> 0;
    const header = new Uint8Array(30 + filename.length), h = new DataView(header.buffer);
    h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x800, true);
    h.setUint16(12, 33, true); h.setUint32(14, crc, true); h.setUint32(18, blob.size, true); h.setUint32(22, blob.size, true); h.setUint16(26, filename.length, true); header.set(filename, 30);
    const central = new Uint8Array(46 + filename.length), c = new DataView(central.buffer);
    c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x800, true); c.setUint16(14, 33, true);
    c.setUint32(16, crc, true); c.setUint32(20, blob.size, true); c.setUint32(24, blob.size, true); c.setUint16(28, filename.length, true); c.setUint32(42, this.offset, true); central.set(filename, 46);
    this.parts.push(header, blob); this.directory.push(central); this.offset += header.length + blob.size; this.directoryBytes += central.length;
  }
  finish() {
    checkAbort(this.signal);
    const length = this.directory.reduce((n, b) => n + b.length, 0), end = new Uint8Array(22), e = new DataView(end.buffer);
    e.setUint32(0, 0x06054b50, true); e.setUint16(8, this.directory.length, true); e.setUint16(10, this.directory.length, true); e.setUint32(12, length, true); e.setUint32(16, this.offset, true);
    const result = new Blob([...this.parts, ...this.directory, end], { type: 'application/epub+zip' });
    this.parts.length = this.directory.length = 0;
    if (result.size > MAX_OUTPUT) throw new Error('The EPUB exceeds the separate 256 MB output safety limit.');
    return result;
  }
}
