import {chromium,webkit} from 'playwright';
import {createServer} from 'node:http';
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {join,extname,resolve} from 'node:path';
import assert from 'node:assert/strict';
const root=resolve('dist');
const server=createServer(async(req,res)=>{try{const path=new URL(req.url,'http://localhost').pathname;const file=join(root,path.endsWith('/')?path+'index.html':path);if(!file.startsWith(root+'/'))throw 0;const data=await readFile(file);res.setHeader('content-type',({'.html':'text/html','.js':'application/javascript','.mjs':'application/javascript','.css':'text/css','.webmanifest':'application/manifest+json','.wasm':'application/wasm','.png':'image/png'})[extname(file)]||'application/octet-stream');res.end(data)}catch{res.statusCode=404;res.end('Not found')}});
await new Promise(r=>server.listen(4261,'127.0.0.1',r));await mkdir('test-results',{recursive:true});
const browser=await (process.env.TEST_BROWSER==='webkit'?webkit:chromium).launch({...((process.env.TEST_BROWSER!=='webkit'&&process.env.CHROME_PATH)?{executablePath:process.env.CHROME_PATH}:{}),args:process.env.TEST_BROWSER==='webkit'?[]:['--no-sandbox'],...(process.env.LIVE_URL?{proxy:{server:process.env.HTTPS_PROXY}}:{})});
const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,acceptDownloads:true,ignoreHTTPSErrors:true});const page=await context.newPage();page.setDefaultTimeout(90000);const consoleErrors=[];page.on('pageerror',e=>consoleErrors.push(e.message));const remote=[];context.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(process.env.LIVE_URL||'http://127.0.0.1:4261/'))remote.push(r.url())});
const url=process.env.LIVE_URL||'http://127.0.0.1:4261/';
const choose=async name=>{await page.locator('#file').setInputFiles('test-results/'+name);await page.locator('#selection').waitFor({state:'visible'});};
const convert=async()=>{await page.locator('#convert').click();await page.locator('#result').waitFor({state:'visible'});};
const save=async path=>{const event=page.waitForEvent('download');await page.locator('#download').click();const d=await event;await d.saveAs('test-results/'+path);assert.ok(d.suggestedFilename().match(/\.(pdf|epub)$/));};
const reset=async()=>{page.once('dialog',d=>d.accept());await page.locator('#new').click();await page.locator('#choose-area').waitFor({state:'visible'});};
try{
 await page.goto(url);await page.locator('#choose-area').waitFor();await page.screenshot({path:'test-results/mobile-home.png',fullPage:true});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
 await page.getByText('Ready offline',{exact:true}).waitFor();await page.evaluate(()=>navigator.serviceWorker.ready);await page.reload();await page.waitForFunction(()=>navigator.serviceWorker.controller);
 await choose('three-pages.pdf');await convert();assert.match(await page.locator('#result-info').textContent(),/3 pages preserved/);await save('from-pdf.epub');await page.screenshot({path:'test-results/mobile-ready.png',fullPage:true});await reset();
 for(const file of ['book3.epub','book2.epub','hostile.epub']){await choose(file);await convert();await save(file.replace('.epub','.pdf'));if(file==='hostile.epub'){assert.match(await page.locator('#warning-list').textContent(),/Active book content was removed/);assert.match(await page.locator('#warning-list').textContent(),/Remote/);}await reset();}
 await choose('from-pdf.epub');await convert();assert.match(await page.locator('#result-info').textContent(),/3 embedded images/);await save('roundtrip.pdf');await reset();
 for(const [file,pattern] of [['protected.pdf',/password protected/],['restricted.pdf',/restricts copying/],['broken.pdf',/Invalid PDF|invalid|PDF/i],['drm.epub',/DRM|encrypted/],['traversal.epub',/Unsafe/],['entity.epub',/entities/],['malformed.epub',/malformed/],['missing-image.epub',/missing/],['bomb.epub',/limits|limit/]]){
  await choose(file);await page.locator('#convert').click();await page.locator('#error').waitFor({state:'visible'});assert.match(await page.locator('#error-message').textContent(),pattern,file);await page.locator('#change').click();
 }
 for(const file of ['oversized.pdf','unsupported.txt']){await page.locator('#file').setInputFiles('test-results/'+file);await page.locator('#error').waitFor({state:'visible'});assert.match(await page.locator('#error-message').textContent(),file.startsWith('oversized')?/30 MB/:/doesn’t look/);}
 await choose('book3.epub');await page.locator('#convert').click();await page.locator('#cancel').click();await page.locator('#selection').waitFor({state:'visible'});assert.match(await page.locator('#notice').textContent(),/cancelled/);await convert();await reset();
 // Prove download fallback, user-initiated share, and cancellation retain the output.
 await page.evaluate(()=>{Object.defineProperty(navigator,'canShare',{configurable:true,value:()=>true});Object.defineProperty(navigator,'share',{configurable:true,value:async d=>{window.shareEvidence={name:d.files[0].name,size:d.files[0].size,type:d.files[0].type,activation:navigator.userActivation.isActive};}})});
 await choose('book3.epub');await convert();await page.locator('#save').click();assert.equal(await page.evaluate(()=>shareEvidence.activation),true);assert.match(await page.evaluate(()=>shareEvidence.type),/pdf/);
 await page.evaluate(()=>Object.defineProperty(navigator,'share',{configurable:true,value:async()=>{throw new DOMException('cancelled','AbortError')}}));await page.locator('#save').click();assert.match(await page.locator('#save-status').textContent(),/cancelled/);assert.equal(await page.locator('#result').isVisible(),true);await reset();
 await page.evaluate(()=>Object.defineProperty(navigator,'canShare',{configurable:true,value:()=>false}));await choose('book3.epub');await convert();const fallback=page.waitForEvent('download');await page.locator('#save').click();await fallback;await reset();
 if(process.env.TEST_BROWSER==='webkit'&&!process.env.LIVE_URL){await new Promise(r=>server.close(r));}else await context.setOffline(true);await page.reload();await page.locator('#choose-area').waitFor();await choose('three-pages.pdf');await convert();await save('offline.epub');await reset();await choose('book3.epub');await convert();await save('offline.pdf');await reset();await context.setOffline(false);
 for(const width of [320,390,768]){await page.setViewportSize({width,height:844});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);}
 assert.deepEqual(remote,[]);assert.deepEqual(consoleErrors,[]);console.log('PASS mobile '+(process.env.TEST_BROWSER||'chromium')+': both formats, EPUB2/3, 3 pages/scans, embedded images, roundtrip, offline/reload both directions, cancel/retry, error recovery, share activation/cancel, download fallback, no external requests, widths 320/390/768.');
 await writeFile('test-results/ui-report.json',JSON.stringify({url,engine:(process.env.TEST_BROWSER||'chromium')+' mobile viewport (not physical iPhone)',remote,consoleErrors,pass:true},null,2));
}finally{await browser.close();server.close();}
