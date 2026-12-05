import { chromium, webkit } from 'playwright';
import { createServer } from 'node:http';
import { readFile, mkdir, writeFile, stat } from 'node:fs/promises';
import { resolve, join, extname, basename } from 'node:path';
import assert from 'node:assert/strict';
const root = resolve('dist'), fixtureRoot = resolve('test-results/large');
const server = createServer(async (req, res) => {
  try {
    const pathname = new URL(req.url, 'http://localhost').pathname;
    const path = join(root, pathname.endsWith('/') ? pathname + 'index.html' : pathname);
    if (!path.startsWith(root + '/')) throw new Error();
    res.setHeader('content-type', ({ '.html': 'text/html', '.js': 'application/javascript', '.mjs': 'application/javascript', '.css': 'text/css', '.wasm': 'application/wasm' })[extname(path)] || 'application/octet-stream');
    res.end(await readFile(path));
  } catch { res.statusCode = 404; res.end(); }
});
await new Promise(r => server.listen(4263, '127.0.0.1', r));
const engine = process.env.TEST_BROWSER === 'webkit' ? webkit : chromium;
const browser = await engine.launch({ ...(engine === chromium && process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}), args: engine === chromium ? ['--no-sandbox', ...(process.env.TEST_IGNORE_CERT_ERRORS === '1' ? ['--ignore-certificate-errors'] : [])] : [], ...(process.env.LIVE_URL && process.env.HTTPS_PROXY ? { proxy: { server: process.env.HTTPS_PROXY } } : {}) });
const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, ignoreHTTPSErrors: true, acceptDownloads: true });
const page = await context.newPage(); page.setDefaultTimeout(300000);
const url = process.env.LIVE_URL || 'http://127.0.0.1:4263/';
const errors = [], requests = [];
page.on('pageerror', e => errors.push(e.message));
context.on('request', r => { if (/^https?:/.test(r.url()) && (!r.url().startsWith(url) || r.method() !== 'GET')) requests.push({ url: r.url(), method: r.method() }); });
const outputFolder=process.env.LIVE_URL?'production':process.env.TEST_BROWSER||'chromium';
const outputRoot=join(fixtureRoot,'out',outputFolder);
const results = []; await mkdir(outputRoot, { recursive: true });
async function instrument() {
  await page.evaluate(() => {
    window.folioReads = { count: 0, total: 0, max: 0 };
    const original = Blob.prototype.arrayBuffer;
    Blob.prototype.arrayBuffer = function () {
      folioReads.count++; folioReads.total += this.size; folioReads.max = Math.max(folioReads.max, this.size);
      if (this.size > 64 * 1024 * 1024) throw new Error('TEST: whole-source read exceeded 64 MiB');
      return original.call(this);
    };
  });
}
async function clear() { page.once('dialog', d => d.accept()); await page.locator('#new').click(); await page.locator('#choose-area').waitFor(); }
async function run(name, label = 'online') {
  await page.evaluate(() => { window.folioReads = { count: 0, total: 0, max: 0 }; });
  await page.locator('#file').setInputFiles(join(fixtureRoot, name)); await page.locator('#selection').waitFor();
  const started = Date.now(); await page.locator('#convert').click();
  await Promise.race([page.locator('#result').waitFor({ state: 'visible' }), page.locator('#error').waitFor({ state: 'visible' }).then(async () => { throw new Error(name + ': ' + await page.locator('#error-message').textContent()); })]);
  const extension = name.endsWith('.pdf') ? '.epub' : '.pdf';
  const target = label + '-' + basename(name, extname(name)) + extension;
  const event = page.waitForEvent('download'); await page.locator('#download').click(); const download = await event; await download.saveAs(join(outputRoot, target));
  const sourceBytes = (await stat(join(fixtureRoot, name))).size, outputBytes = (await stat(join(outputRoot, target))).size;
  const reads = await page.evaluate(() => folioReads);
  assert.ok(sourceBytes > 30 * 1024 * 1024); assert.ok(outputBytes < sourceBytes, 'A real large fixture should compact without padding output'); assert.ok(reads.max <= 64 * 1024 * 1024);
  const result = { name, label, sourceBytes, outputBytes, seconds: (Date.now() - started) / 1000, mainThreadBlobReads: reads, info: await page.locator('#result-info').textContent(), output: outputFolder+'/'+target };
  results.push(result); console.log(JSON.stringify(result));
  await clear();
}
try {
  await page.goto(url); await page.locator('#offline').filter({ hasText: 'Ready offline' }).waitFor(); await page.reload(); await page.waitForFunction(() => navigator.serviceWorker.controller); await instrument();
  for (const name of process.env.MEDIUM_ONLY ? ['above-30.pdf', 'above-30.epub'] : ['above-30.pdf', 'above-30.epub', 'near-500.pdf', 'near-500.epub']) await run(name);
  // Same source, same page-image payloads. ZIP ID/date and PDF metadata may differ.
  await run('above-30.pdf', 'repeat'); await run('above-30.epub', 'repeat');
  // Sparse above-ceiling file: actual UI rejects by file metadata before any Blob read.
  await page.evaluate(() => { window.folioReads = { count: 0, total: 0, max: 0 }; });
  await page.locator('#file').setInputFiles('test-results/oversized.pdf'); await page.locator('#error').waitFor();
  assert.match(await page.locator('#error-message').textContent(), /500 MB/); assert.equal(await page.evaluate(() => folioReads.total), 0);
  // A 201-page PDF now converts successfully; only independent resource guards apply.
  await page.locator('#file').setInputFiles(join(fixtureRoot, '201-pages.pdf')); await page.locator('#selection').waitFor(); await page.locator('#convert').click(); await page.locator('#result').waitFor(); assert.match(await page.locator('#result-info').textContent(), /201 pages preserved/); await clear();
  for (const name of ['near-500.epub', 'near-500.pdf']) {
    await page.locator('#file').setInputFiles(join(fixtureRoot, name)); await page.locator('#selection').waitFor(); await page.locator('#convert').click();
    await page.locator('#progress-label').filter({ hasText: name.endsWith('pdf') ? 'Rendering page' : 'Reading chapter' }).waitFor(); await page.locator('#cancel').click(); await page.locator('#selection').waitFor(); assert.match(await page.locator('#notice').textContent(), /cancelled/); await page.locator('#change').click();
  }
  if (engine === webkit && !process.env.LIVE_URL) await new Promise(r => server.close(r)); else await context.setOffline(true);
  await page.reload(); await page.locator('#choose-area').waitFor(); await instrument(); await run('above-30.pdf', 'offline'); await run('above-30.epub', 'offline');
  assert.deepEqual(errors, []); assert.deepEqual(requests, []);
  const report = { url, engine: process.env.TEST_BROWSER || 'chromium', physicalIPhone: false, results, errors, requests, ceilingRejectedBeforeReads: true, over200PagesAccepted: true, cancellationRecovered: true, pass: true };
  await writeFile('test-results/large/' + (process.env.LIVE_URL ? 'production' : process.env.TEST_BROWSER || 'chromium') + '-report.json', JSON.stringify(report, null, 2));
  console.log('PASS: large-file mobile UI, independent output sizes, bounded reads, repeat compression, offline both directions, size guard and over-200-page acceptance, cancellation and recovery; no document network requests.');
} catch (e) { await page.screenshot({ path: 'test-results/large/failure.png', fullPage: true }).catch(() => {}); throw e; }
finally { await browser.close(); server.close(); }
