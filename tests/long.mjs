import { chromium, webkit } from 'playwright';
import { createServer } from 'node:http';
import { readFile, mkdir, writeFile, stat } from 'node:fs/promises';
import { resolve, join, extname } from 'node:path';
import assert from 'node:assert/strict';
const pages=Number(process.env.LONG_PAGES||1001);
const root=resolve('dist'),resultRoot=resolve('test-results/long-'+pages),fixture=join(resultRoot,pages+'-pages.pdf');
const server=createServer(async(req,res)=>{try{const p=new URL(req.url,'http://localhost').pathname;const file=join(root,p.endsWith('/')?p+'index.html':p);if(!file.startsWith(root+'/'))throw 0;res.setHeader('content-type',({'.html':'text/html','.js':'application/javascript','.mjs':'application/javascript','.css':'text/css','.wasm':'application/wasm'})[extname(file)]||'application/octet-stream');res.end(await readFile(file));}catch{res.statusCode=404;res.end();}});
await new Promise(r=>server.listen(4264,'127.0.0.1',r));
const engine=process.env.TEST_BROWSER==='webkit'?webkit:chromium;
const browser=await engine.launch({...((engine===chromium&&process.env.CHROME_PATH)?{executablePath:process.env.CHROME_PATH}:{}),args:engine===chromium?['--no-sandbox',...(process.env.TEST_IGNORE_CERT_ERRORS==='1'?['--ignore-certificate-errors']:[])]:[],...((process.env.LIVE_URL&&process.env.HTTPS_PROXY)?{proxy:{server:process.env.HTTPS_PROXY}}:{})});
const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,ignoreHTTPSErrors:true,acceptDownloads:true});
const page=await context.newPage();page.setDefaultTimeout(300000);
const url=process.env.LIVE_URL||'http://127.0.0.1:4264/';const folder=process.env.LIVE_URL?'production':process.env.TEST_BROWSER||'chromium';const output=join(resultRoot,folder);await mkdir(output,{recursive:true});
const errors=[],remote=[],results=[];page.on('pageerror',e=>errors.push(e.message));context.on('request',r=>{if(/^https?:/.test(r.url())&&(!r.url().startsWith(url)||r.method()!=='GET'))remote.push(r.url());});
async function choose(path){await page.locator('#file').setInputFiles(path);await page.locator('#selection').waitFor();}
async function reset(){page.once('dialog',d=>d.accept());await page.locator('#new').click();await page.locator('#choose-area').waitFor();}
async function convert(path,name){await choose(path);const start=Date.now();await page.locator('#convert').click();await Promise.race([page.locator('#result').waitFor(),page.locator('#error').waitFor().then(async()=>{throw new Error(await page.locator('#error-message').textContent());})]);const event=page.waitForEvent('download');await page.locator('#download').click();const download=await event;const target=join(output,name);await download.saveAs(target);const result={name,seconds:(Date.now()-start)/1000,size:(await stat(target)).size,info:await page.locator('#result-info').textContent()};results.push(result);console.log(JSON.stringify(result));return target;}
try{
 await page.goto(url);await page.locator('#offline').filter({hasText:'Ready offline'}).waitFor();await page.reload();await page.waitForFunction(()=>navigator.serviceWorker.controller);
 assert.ok(!(await page.locator('.about').textContent()).includes('200 PDF pages'));
 const epub=await convert(fixture,'online.epub');assert.match(await page.locator('#result-info').textContent(),new RegExp(pages+' pages preserved'));
 await page.evaluate(()=>{Object.defineProperty(navigator,'canShare',{configurable:true,value:()=>true});Object.defineProperty(navigator,'share',{configurable:true,value:async d=>{window.shareProof={name:d.files[0].name,type:d.files[0].type,active:navigator.userActivation.isActive,size:d.files[0].size};}});});
 await page.locator('#save').click();assert.equal(await page.evaluate(()=>shareProof.active),true);assert.equal(await page.evaluate(()=>shareProof.type),'application/epub+zip');await reset();
 await convert(epub,'online-roundtrip.pdf');assert.match(await page.locator('#result-info').textContent(),new RegExp(pages+' reading-order sections · '+pages+' embedded images'));await reset();
 await choose(fixture);await page.locator('#convert').click();await page.waitForFunction(()=>{const m=document.getElementById('progress-label').textContent.match(/^Rendering page (\d+)/);return m&&+m[1]>=10;});await page.locator('#cancel').click();await page.locator('#selection').waitFor();assert.match(await page.locator('#notice').textContent(),/cancelled/);await page.locator('#change').click();
 for(const [name,expected]of[['oversized-pixels.epub',/16 megapixel/],['oversized-chapter.epub',/2 MB safety limit/],['oversized-entry.epub',/64 MB per entry/],['oversized-directory.epub',/2 MB structural-byte/]]){
  await choose(resolve('test-results/resources',name));await page.locator('#convert').click();await page.locator('#error').waitFor();assert.match(await page.locator('#error-message').textContent(),expected);await page.locator('#change').click();
 }
 if(engine===webkit&&!process.env.LIVE_URL)await new Promise(r=>server.close(r));else await context.setOffline(true);
 await page.reload();await page.locator('#choose-area').waitFor();const offlineEpub=await convert(fixture,'offline.epub');assert.match(await page.locator('#result-info').textContent(),new RegExp(pages+' pages preserved'));await reset();await convert(offlineEpub,'offline-roundtrip.pdf');assert.match(await page.locator('#result-info').textContent(),new RegExp(pages+' reading-order sections · '+pages+' embedded images'));await page.screenshot({path:join(output,'ready.png'),fullPage:true});await reset();
 assert.deepEqual(errors,[]);assert.deepEqual(remote,[]);
 await writeFile(join(output,'report.json'),JSON.stringify({url,engine:process.env.TEST_BROWSER||'chromium',physicalIPhone:false,pages,results,errors,remote,resourceSizeRejections:true,cancellationAfter10Pages:true,shareUserActivation:true,offlineRoundtrip:true,pass:true},null,2));
 console.log('PASS '+pages+'-page mobile UI: PDF→EPUB→PDF online and offline; mid-document cancel/recovery; download/share activation; no document network requests.');
}catch(e){await page.screenshot({path:join(output,'failure.png'),fullPage:true}).catch(()=>{});throw e;}finally{await browser.close();server.close();}
