import { BlobZip } from './blob-zip.js';
import { checkInput, checkAbort, MiB } from './limits.js';
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
export async function pdfToEpub(file,title,signal,progress){
 checkInput(file); checkAbort(signal);
 const pdfjs=await import(new URL('./vendor/pdf.mjs',import.meta.url).href);pdfjs.GlobalWorkerOptions.workerSrc=new URL('./vendor/pdf.worker.mjs',import.meta.url).href;
 const base=new URL('./vendor/',import.meta.url).href;
 const initial=new Uint8Array(await file.slice(0,64*1024).arrayBuffer());
 let rangeFailure=null, stopped=false, queue=Promise.resolve();
 const range=new pdfjs.PDFDataRangeTransport(file.size,initial,true);
 range.abort=()=>{stopped=true;};
 range.requestDataRange=(begin,end)=>{
  queue=queue.then(async()=>{
   if(stopped||signal.aborted)return;
   if(begin<0||end>file.size||end<=begin||end-begin>64*MiB)throw new Error('This PDF requires an unusually large read (over 64 MB). Split or optimize it first.');
   const chunk=new Uint8Array(await file.slice(begin,end).arrayBuffer());
   if(!stopped&&!signal.aborted)range.onDataRange(begin,chunk);
  }).catch(error=>{rangeFailure=error;task.destroy();});
 };
 const task=pdfjs.getDocument({range,rangeChunkSize:256*1024,length:file.size,isEvalSupported:false,enableXfa:false,enableHWA:false,enableWebGPU:false,cMapUrl:base+'cmaps/',cMapPacked:true,standardFontDataUrl:base+'standard_fonts/',wasmUrl:base+'wasm/',stopAtErrors:true,maxImageSize:16e6,canvasMaxAreaInBytes:16*1024*1024,useSystemFonts:false,disableAutoFetch:true,disableStream:true});
 const cancel=()=>task.destroy();signal.addEventListener('abort',cancel,{once:true});
 try{
  const doc=await task.promise;if(signal.aborted)throw new DOMException('Cancelled','AbortError');
  const permissions=await doc.getPermissions();if(permissions&&!(permissions.has?.(pdfjs.PermissionFlag.COPY)??permissions.includes?.(pdfjs.PermissionFlag.COPY)))throw new Error('This PDF restricts copying. Use an unrestricted copy from its author.');
  const archive=new BlobZip(signal);
  await archive.add('mimetype','application/epub+zip');
  await archive.add('META-INF/container.xml','<?xml version="1.0"?><container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="EPUB/package.opf" media-type="application/oebps-package+xml"/></rootfiles></container>');
  let manifest='',spine='',nav='';
  for(let i=1;i<=doc.numPages;i++){
   if(signal.aborted)throw new DOMException('Cancelled','AbortError');progress(5+Math.round(85*(i-1)/doc.numPages),`Rendering page ${i} of ${doc.numPages}`);
   const page=await doc.getPage(i),unit=page.getViewport({scale:1});if(!Number.isFinite(unit.width*unit.height)||unit.width<=0||unit.height<=0)throw new Error('A PDF page has invalid dimensions.');
   const scale=Math.min(2,Math.sqrt(4e6/(unit.width*unit.height)),4096/unit.width,4096/unit.height);const viewport=page.getViewport({scale});
   // Keep readback and transform state deterministic across long WebKit conversions.
   const canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.floor(viewport.width));canvas.height=Math.max(1,Math.floor(viewport.height));const context=canvas.getContext('2d',{alpha:false,willReadFrequently:true});context.setTransform(1,0,0,1,0,0);
   const render=page.render({canvasContext:context,viewport,background:'rgb(255,255,255)',annotationMode:pdfjs.AnnotationMode.ENABLE});const stop=()=>render.cancel();signal.addEventListener('abort',stop,{once:true});
   try{await render.promise;}finally{signal.removeEventListener('abort',stop)}
   const encode=type=>new Promise((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(new Error('Your device couldn’t render this page. Try a smaller PDF.')),type,.9));
   // Keep crisp, lossless text pages when PNG is smaller; use quality JPEG for scans/photos.
   let blob=await encode('image/jpeg');const png=await encode('image/png');if(png.size<blob.size)blob=png;
   const extension=blob.type==='image/png'?'png':'jpg', mime=blob.type;
   const w=canvas.width,h=canvas.height;canvas.width=canvas.height=1;page.cleanup();
   await archive.add(`EPUB/images/page-${i}.${extension}`,blob);
   await archive.add(`EPUB/page-${i}.xhtml`,`<?xml version="1.0" encoding="UTF-8"?><html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" lang="en" xml:lang="en"><head><title>Page ${i}</title><meta name="viewport" content="width=${w}, height=${h}"/><style>html,body{margin:0;padding:0;width:${w}px;height:${h}px}img{display:block;width:100%;height:100%}</style></head><body><img src="images/page-${i}.${extension}" alt="Page ${i} of ${esc(title)}"/></body></html>`);
   manifest+=`<item id="page${i}" href="page-${i}.xhtml" media-type="application/xhtml+xml"/><item id="image${i}" href="images/page-${i}.${extension}" media-type="${mime}"/>`;
   spine+=`<itemref idref="page${i}"/>`;nav+=`<li><a href="page-${i}.xhtml">Page ${i}</a></li>`;await new Promise(r=>setTimeout(r,0));
  }
  progress(94,'Packaging every page into EPUB');if(signal.aborted)throw new DOMException('Cancelled','AbortError');
  await archive.add('EPUB/nav.xhtml',`<?xml version="1.0" encoding="UTF-8"?><html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" lang="en" xml:lang="en"><head><title>Contents</title></head><body><nav epub:type="toc" id="toc"><h1>Contents</h1><ol>${nav}</ol></nav><nav epub:type="page-list"><h2>Pages</h2><ol>${nav}</ol></nav></body></html>`);
  const uid='urn:uuid:'+crypto.randomUUID();
  await archive.add('EPUB/package.opf',`<?xml version="1.0" encoding="UTF-8"?><package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="book-id"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="book-id">${uid}</dc:identifier><dc:title>${esc(title)}</dc:title><dc:language>en</dc:language><meta property="dcterms:modified">${new Date().toISOString().replace(/\.\d+Z$/,'Z')}</meta><meta property="rendition:layout">pre-paginated</meta><meta property="rendition:orientation">auto</meta><meta property="rendition:spread">none</meta></metadata><manifest><item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>${manifest}</manifest><spine>${spine}</spine></package>`);
  return {blob:archive.finish(),info:`${doc.numPages} pages preserved · fixed-layout EPUB`,warnings:['Pages are images. Text does not reflow, and is not searchable. Image resolution is limited to 4 megapixels per page.']};
 }catch(e){if(rangeFailure)throw rangeFailure;if(signal.aborted)throw new DOMException('Cancelled','AbortError');if(e.name==='PasswordException')throw new Error('This PDF is password protected. Open an unprotected copy you’re authorized to use. Folio doesn’t remove passwords.');throw e;}finally{signal.removeEventListener('abort',cancel);await task.destroy();}
}
