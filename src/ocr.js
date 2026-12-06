import {checkAbort,MiB} from './limits.js';
const ROOT=new URL('./ocr/7.0.0-eng1/',import.meta.url);
export function needsOcr(text,viewport,operators,ops){
 const chars=text.items.reduce((n,i)=>n+i.text.replace(/\s/g,'').length,0);
 if(!text.usable)return true;
 const images=new Set(['paintImageXObject','paintInlineImageXObject','paintImageMaskXObject','paintImageXObjectRepeat'].map(n=>ops[n]));
 const hasImage=operators?.fnArray.some(n=>images.has(n));
 const area=text.items.reduce((n,i)=>n+Math.max(0,i.end-i.x)*i.size,0)/(viewport.width*viewport.height);
 return hasImage&&(chars<160||area<.02);
}
async function prepare(signal,progress){
 checkAbort(signal);const manifestUrl=new URL('assets.json',ROOT).href;let response=await caches.match(manifestUrl);
 if(!response){try{response=await fetch(manifestUrl,{signal,cache:'no-cache'});}catch(e){checkAbort(signal);throw new Error('English OCR is not ready offline. Connect once and complete OCR setup, then try again.');}}
 if(!response.ok)throw new Error('English OCR is not ready offline. Connect once and complete OCR setup, then try again.');const manifest=await response.clone().json();
 if(manifest.version!=='7.0.0-eng1'||!Array.isArray(manifest.files)||manifest.files.length>20)throw new Error('Invalid OCR asset manifest.');
 const cache=await caches.open('folio-ocr-'+manifest.hash);let count=0;
 for(const item of manifest.files){checkAbort(signal);if(!/^[a-z0-9._-]+$/i.test(item.name)||!Number.isSafeInteger(item.bytes)||item.bytes>16*MiB)throw new Error('Invalid OCR asset metadata.');const url=new URL(item.name,ROOT).href;
  progress(`English OCR setup ${++count}/${manifest.files.length} · ${(manifest.bytes/MiB).toFixed(1)} MB once`);
  if(await cache.match(url))continue;let asset;try{asset=await fetch(url,{signal,cache:'no-cache'});}catch(e){checkAbort(signal);throw new Error('OCR setup did not finish. Connect and retry; completed static downloads are retained.');}
  if(!asset.ok)throw new Error('An OCR asset could not be downloaded. Connect and retry.');const body=await asset.clone().arrayBuffer();if(body.byteLength!==item.bytes)throw new Error('An OCR download was incomplete. Retry online.');const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',body)),x=>x.toString(16).padStart(2,'0')).join('');if(hash!==item.sha256)throw new Error('An OCR asset failed its integrity check. Retry online.');await cache.put(url,asset);
 }
 await cache.put(manifestUrl,response);checkAbort(signal);
}
// Uses the pinned Tesseract.js 7 worker protocol so its native Worker can be terminated
// immediately, including during initialization. No global Worker overrides or nested workers.
export function createOcrSession(signal,progress){
 let worker=null,ready=null,sequence=0,currentProgress=progress;const pending=new Map();
 const abortError=()=>new DOMException('Conversion cancelled','AbortError');
 function close(error=new Error('OCR worker closed')){worker?.terminate();worker=null;for(const job of pending.values())job.reject(error);pending.clear();}
 const cancel=()=>close(abortError());signal.addEventListener('abort',cancel,{once:true});
 function job(action,payload,transfer=[]){checkAbort(signal);return new Promise((resolve,reject)=>{const jobId=String(++sequence);pending.set(jobId,{resolve,reject});worker.postMessage({workerId:'folio-english',jobId,action,payload},transfer);});}
 async function initialize(){await prepare(signal,label=>currentProgress(label));checkAbort(signal);worker=new Worker(new URL('worker.min.js',ROOT));
  worker.onmessage=({data})=>{const item=pending.get(data.jobId);if(data.status==='progress'){currentProgress(data.data?.status==='recognizing text'?`Recognizing English text · ${Math.round((data.data.progress||0)*100)}%`:'Preparing English OCR');return;}if(!item)return;pending.delete(data.jobId);data.status==='resolve'?item.resolve(data.data):item.reject(new Error('English OCR failed: '+String(data.data).slice(0,250)));};worker.onerror=()=>close(new Error('Your device could not initialize English OCR. Try a smaller document or leave OCR off.'));
  await job('load',{options:{lstmOnly:true,corePath:ROOT.href,logging:false}});await job('loadLanguage',{langs:'eng',options:{langPath:ROOT.href,cacheMethod:'none',gzip:true,lstmOnly:true}});await job('initialize',{langs:'eng',oem:1,config:{}});await job('setParameters',{params:{tessedit_pageseg_mode:'3',user_defined_dpi:'150'}});
 }
 return{async recognize(blob,onProgress=progress){currentProgress=onProgress;checkAbort(signal);ready??=initialize();await ready;checkAbort(signal);currentProgress('Recognizing English text');const bytes=new Uint8Array(await blob.arrayBuffer());const data=await job('recognize',{image:bytes,options:{rotateAuto:true},output:{text:true,tsv:true,blocks:false}},[bytes.buffer]);checkAbort(signal);if(typeof data.tsv!=='string'||data.tsv.length*2>2*MiB)throw new Error('An OCR page exceeds the 2 MB text-result budget. Split or simplify the scan.');return data;},close(){signal.removeEventListener('abort',cancel);close();}};
}
export function ocrText(data,width,height,viewport,native){
 const words=[];const lines=new Map();let useful=0,confidence=0;
 for(const row of data.tsv.split('\n').slice(1)){const c=row.split('\t');if(c[0]!=='5'||c.length<12)continue;const [x,y,w,h,conf]=c.slice(6,11).map(Number),text=c.slice(11).join('\t').trim();if(!text||conf<45||!/[\p{L}\p{N}]/u.test(text)||![x,y,w,h,conf].every(Number.isFinite)||x<0||y<0||w<=0||h<=0||x+w>width+2||y+h>height+2)continue;const key=c.slice(1,5).join(':');const item={text,x:x*viewport.width/width,y:(y+h)*viewport.height/height,end:(x+w)*viewport.width/width,size:h*viewport.height/height,font:'ocr',dir:'ltr',line:key,confidence:conf};words.push(item);lines.set(key,Math.max(lines.get(key)||0,item.y));useful+=text.length;confidence+=text.length*conf;}
 confidence=useful?confidence/useful:0;const nativeChars=native.items.reduce((n,i)=>n+i.text.trim().length,0);
 if(confidence<60||useful<8||useful<nativeChars*1.15)return{...native,ocrUsed:false,ocrConfidence:confidence};
 const items=native.items.slice();for(const word of words){word.y=lines.get(word.line);const center=(word.x+word.end)/2,cy=word.y-word.size*.4;const covered=native.items.some(i=>center>=i.x-1&&center<=i.end+1&&cy>=i.y-i.size*1.3&&cy<=i.y+i.size*.3);if(!covered)items.push(word);}
 return{items,styles:{...native.styles,ocr:{fontFamily:'serif'}},lang:native.lang==='und'?'en':native.lang,unusual:true,usable:true,ocrUsed:true,ocrConfidence:confidence};
}
export async function rasterForOcr(page,unit,pdfjs,signal,{fraction=1}={}){
 const scale=Math.min(2.5,Math.sqrt(2e6/(unit.width*unit.height*fraction)),3000/unit.width,4000/unit.height);const viewport=page.getViewport({scale});const canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.floor(viewport.width));canvas.height=Math.max(1,Math.floor(viewport.height*fraction));const context=canvas.getContext('2d',{alpha:false,willReadFrequently:true});context.setTransform(1,0,0,1,0,0);const render=page.render({canvasContext:context,viewport,background:'rgb(255,255,255)',annotationMode:pdfjs.AnnotationMode.ENABLE});const cancel=()=>render.cancel();signal.addEventListener('abort',cancel,{once:true});try{await render.promise;checkAbort(signal);const blob=await new Promise((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(new Error('Could not prepare a scan for OCR.')),'image/png'));return{blob,width:canvas.width,height:canvas.height,viewport:{width:unit.width,height:unit.height*fraction}};}finally{canvas.width=canvas.height=1;signal.removeEventListener('abort',cancel);}
}
