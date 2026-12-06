import {epubToDefinition} from './epub.js';
import {checkInput,MAX_OUTPUT} from './limits.js';
import {pdfToEpub} from './pdf.js';
const $=id=>document.getElementById(id);
let selected=null,kind=null,output=null,busy=false,aborter=null,pdfWorker=null,downloadUrl=null,waiting=null,registration=null;
const safe=()=>!busy&&!output&&!selected;
const size=n=>n<1024*1024?(n/1024).toFixed(0)+' KB':(n/1024/1024).toFixed(1)+' MB';
function view(name){for(const id of ['choose-area','selection','working','result'])$(id).hidden=id!==name;for(let i=1;i<=3;i++)$('step'+i).classList.toggle('current',i===(name==='choose-area'||name==='selection'?1:name==='working'?2:3));}
function error(message){$('error').hidden=false;$('error-message').textContent=message;}
function clearError(){$('error').hidden=true;$('notice').textContent='';}
function report(value,label){$('progress').value=value;$('progress-label').textContent=label;}
function clearOutput(){output=null;if(downloadUrl)URL.revokeObjectURL(downloadUrl);downloadUrl=null;}
function reset(){clearOutput();selected=null;kind=null;$('file').value='';clearError();view('choose-area');tryUpdate();}
function tryUpdate(){if(waiting){$('update').hidden=false;$('apply-update').disabled=busy;if(safe())waiting.postMessage({type:'CHECK_SAFE'});}}
function conversionNote(){$('conversion-note').textContent=kind==='pdf'?($('searchable').checked?($('ocr').checked?'English OCR adds recognized scan text to a reflowable EPUB. Existing selectable text is reused; recognition can contain errors. Keep Folio open.':'Extracts PDF text into reflowable paragraphs. Scans stay images, and detected figures keep a page-image reference. Check the conversion notes.'):'Every page becomes an image in a fixed-layout EPUB. Scans are included; text won’t reflow or become searchable.'):'Chapters become a readable PDF with text and supported embedded images. Complex book layouts are simplified.';}
$('searchable').addEventListener('change',()=>{$('ocr').disabled=!$('searchable').checked;if(!$('searchable').checked)$('ocr').checked=false;conversionNote();});$('ocr').addEventListener('change',conversionNote);
$('file').addEventListener('change',async e=>{
 const file=e.target.files?.[0];if(!file)return;clearError();
 try{
  checkInput(file);
  const b=new Uint8Array(await file.slice(0,1024).arrayBuffer());const first=new TextDecoder('latin1').decode(b);
  const detected=first.includes('%PDF-')?'pdf':b[0]===80&&b[1]===75&&b[2]===3&&b[3]===4?'epub':null;
  if(!detected)throw new Error('This doesn’t look like a PDF or EPUB. Renaming a file won’t convert its format.');
  selected=file;kind=detected;$('type').textContent=kind.toUpperCase();$('selected-name').textContent=file.name;$('selected-meta').textContent=`${size(file.size)} · ${kind.toUpperCase()} detected`;
  $('auto-chapters').checked=false;$('pdf-chapter-options').hidden=kind!=='pdf';$('searchable').checked=false;$('ocr').checked=false;$('ocr').disabled=true;$('link-contents').checked=false;$('pdf-nav-options').hidden=kind!=='pdf';$('pdf-options').hidden=kind!=='pdf';conversionNote();
  $('convert').replaceChildren(document.createTextNode('Convert to '+(kind==='pdf'?'EPUB':'PDF')+' '));const arrow=document.createElement('span');arrow.textContent='→';arrow.setAttribute('aria-hidden','true');$('convert').append(arrow);view('selection');
 }catch(e){selected=null;kind=null;$('file').value='';view('choose-area');error(e.message);}
});
$('change').onclick=()=>{selected=null;$('file').value='';clearError();view('choose-area');tryUpdate();};
$('cancel').onclick=()=>{aborter?.abort();pdfWorker?.terminate();};
async function createPdf(definition,imageBlobs,signal){
 return new Promise((resolve,reject)=>{const worker=new Worker(new URL('./pdf-worker.js',import.meta.url),{type:'module'});pdfWorker=worker;
  const clean=()=>{worker.terminate();pdfWorker=null;signal.removeEventListener('abort',cancel);};
  const cancel=()=>{clean();reject(new DOMException('Conversion cancelled','AbortError'));};signal.addEventListener('abort',cancel,{once:true});
  worker.onmessage=({data})=>{if(data.progress){if(data.progress===84){for(const key of Object.keys(imageBlobs))delete imageBlobs[key];definition.content.length=0;}report(data.progress,data.label);return;}clean();data.error?reject(new Error(data.error)):resolve(data.blob);};worker.onerror=()=>{clean();reject(new Error('Your device couldn’t finish the PDF. Try a smaller EPUB or reload Folio.'));};worker.postMessage({definition,imageBlobs});
 });
}
$('convert').onclick=async()=>{
 if(!selected||busy)return;clearError();busy=true;aborter=new AbortController();view('working');tryUpdate();report(1,'Opening your file');
 const title=selected.name.replace(/\.(pdf|epub)$/i,'')||'Converted book';const name=title.replace(/[\x00-\x1f/\\:*?"<>|]/g,'_').slice(0,150)+(kind==='pdf'?'.epub':'.pdf');
 try{
  const signal=aborter.signal;let result;
  if(signal.aborted)throw new DOMException('Cancelled','AbortError');
  if(kind==='pdf')result=await pdfToEpub(selected,title,signal,report,{mode:$('searchable').checked?'reflow':'fixed',linkContents:$('link-contents').checked,ocr:$('ocr').checked&&$('searchable').checked,autoChapters:$('auto-chapters').checked});
  else {const book=await epubToDefinition(selected,title,signal,report);report(80,'Laying out your PDF');await new Promise(r=>setTimeout(r,0));if(signal.aborted)throw new DOMException('Cancelled','AbortError');const blob=await createPdf(book.definition,book.imageBlobs,signal);if(blob.size>MAX_OUTPUT)throw new Error('The PDF exceeds the separate 256 MB output safety limit. Split the EPUB first.');result={blob,info:`${book.chapters} reading-order sections · ${book.images} embedded images`,warnings:book.warnings};}
  if(signal.aborted)throw new DOMException('Cancelled','AbortError');clearOutput();output={...result,name};downloadUrl=URL.createObjectURL(result.blob);
  $('result-name').textContent=name;$('result-info').textContent=result.info+' · '+size(result.blob.size);$('result-note').textContent=result.notice||'';$('result-note').hidden=!result.notice;$('save-status').textContent='';$('warnings').hidden=!result.warnings.length;$('warning-list').replaceChildren(...result.warnings.map(s=>{const li=document.createElement('li');li.textContent=s;return li}));view('result');
 }catch(e){view('selection');if(e.name==='AbortError')$('notice').textContent='Conversion cancelled. Your original file is unchanged.';else error(e.message?.includes('maximum allowed size')?'An image exceeds the safe 16 megapixel limit. Resize the PDF’s images and try again.':e.message||'Something went wrong. Try a smaller, unprotected file.');}
 finally{busy=false;aborter=null;tryUpdate();}
};
function download(){if(!output)return;const a=document.createElement('a');a.href=downloadUrl;a.download=output.name;document.body.append(a);a.click();a.remove();$('save-status').textContent='Download started. On iPhone, check Safari Downloads or choose Share → Save to Files from the opened file.';}
$('save').onclick=async()=>{
 if(!output)return;const file=new File([output.blob],output.name,{type:output.blob.type});
 // Share is called directly in the tap handler, preserving iOS user activation.
 if(navigator.canShare?.({files:[file]})&&navigator.share){try{await navigator.share({files:[file],title:output.name});$('save-status').textContent='Share sheet closed. Your file is still available here if you need another copy.';}catch(e){if(e.name==='AbortError')$('save-status').textContent='Save cancelled. Your file is still ready.';else{$('save-status').textContent='Sharing isn’t available. Tap Download a copy to save this file.';}}}else download();
};
$('download').onclick=download;
$('new').onclick=()=>{if(output&&!confirm('Have you saved your converted file? Continuing clears this copy from Folio.'))return;reset();};
window.addEventListener('beforeunload',e=>{if(busy||output){e.preventDefault();e.returnValue='';}});
$('apply-update').onclick=()=>{if(!safe()){$('notice').textContent=busy?'The update will wait until this conversion is finished.':'Save your output, then choose “Convert another file” to allow the update.';return;}waiting?.postMessage({type:'CHECK_SAFE'});};
if('serviceWorker' in navigator){
 let controlled=!!navigator.serviceWorker.controller;
 navigator.serviceWorker.addEventListener('message',event=>{if(event.data?.type==='SAFE_TO_UPDATE')event.ports[0]?.postMessage({safe:safe()});});
 navigator.serviceWorker.addEventListener('controllerchange',()=>{if(controlled&&safe())location.reload();else controlled=true;});
 async function offlineStatus(){try{const ready=await navigator.serviceWorker.ready;const cacheNames=await caches.keys();if(ready.active&&cacheNames.some(n=>n.startsWith('folio-')&&!n.startsWith('folio-ocr-')))$('offline').textContent=navigator.onLine?'Ready offline':'Offline · ready';}catch{}}
 navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'}).then(reg=>{registration=reg;waiting=reg.waiting;tryUpdate();reg.addEventListener('updatefound',()=>{const worker=reg.installing;worker?.addEventListener('statechange',()=>{if(worker.state==='installed'){if(navigator.serviceWorker.controller){waiting=reg.waiting;tryUpdate();}offlineStatus();}});});offlineStatus();}).catch(()=>{$('offline').textContent='Online only';$('notice').textContent='Offline setup didn’t finish. Keep this page online and reload after saving your work.';});
 window.addEventListener('online',()=>{offlineStatus();registration?.update().catch(()=>{});});window.addEventListener('offline',offlineStatus);
 document.addEventListener('visibilitychange',()=>{if(!document.hidden){registration?.update().catch(()=>{});tryUpdate();}});
}else{$('offline').textContent='Online only';}
