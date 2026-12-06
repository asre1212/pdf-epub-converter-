import {createOcrSession,needsOcr,ocrText,rasterForOcr} from './ocr.js';
import {discoverChapters} from './pdf-chapters.js';
import {importPdfNavigation} from './pdf-nav.js';
import { BlobZip } from './blob-zip.js';
import { checkInput, checkAbort, MiB, MAX_MARKUP_BYTES, abortable } from './limits.js';
import { readPdfText, layoutPdfText, hasPageVisuals } from './pdf-text.js';
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
export async function pdfToEpub(file,title,signal,progress,{mode='fixed',linkContents=false,ocr=false,autoChapters=false}={}){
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
  }).catch(error=>{rangeFailure=error;destroy().catch(()=>{});});
 };
 const task=pdfjs.getDocument({range,rangeChunkSize:256*1024,length:file.size,isEvalSupported:false,enableXfa:false,enableHWA:false,enableWebGPU:false,cMapUrl:base+'cmaps/',cMapPacked:true,standardFontDataUrl:base+'standard_fonts/',wasmUrl:base+'wasm/',stopAtErrors:true,maxImageSize:16e6,canvasMaxAreaInBytes:16*1024*1024,useSystemFonts:false,disableAutoFetch:true,disableStream:true});
 let ocrSession=null;let cancelText=null,closing=null;const destroy=()=>closing??=(async()=>{await cancelText?.();await task.destroy()})();const cancel=()=>{destroy().catch(()=>{})};signal.addEventListener('abort',cancel,{once:true});
 try{
  const doc=await task.promise;if(signal.aborted)throw new DOMException('Cancelled','AbortError');
  const permissions=await abortable(doc.getPermissions(),signal);if(permissions&&!(permissions.has?.(pdfjs.PermissionFlag.COPY)??permissions.includes?.(pdfjs.PermissionFlag.COPY)))throw new Error('This PDF restricts copying. Use an unrestricted copy from its author.');
  const getOcr=()=>ocrSession??=createOcrSession(signal,label=>progress(1,label));
  const generated=autoChapters?await discoverChapters(doc,pdfjs,signal,progress,fn=>{cancelText=fn},getOcr):null;
  const navigation=linkContents||autoChapters?await importPdfNavigation(doc,signal,{source:linkContents,generated}):null;
  const archive=new BlobZip(signal);
  await archive.add('mimetype','application/epub+zip');
  await archive.add('META-INF/container.xml','<?xml version="1.0"?><container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="EPUB/package.opf" media-type="application/oebps-package+xml"/></rootfiles></container>');
  const scanOcrOff=autoChapters?'Scan text OCR is off; chapter detection does not transcribe this page.':'OCR is not included.';
  const reflow=mode!=='fixed';let ocrAttempts=0,ocrPages=0;let textPages=0,imageOnlyPages=0,visualPages=0,markupBytes=0,language='und';
  let manifest='',spine='',nav='';
  for(let i=1;i<=doc.numPages;i++){
   if(signal.aborted)throw new DOMException('Cancelled','AbortError');progress((autoChapters?30:5)+Math.round((autoChapters?60:85)*(i-1)/doc.numPages),`${reflow?'Reading':'Rendering'} page ${i} of ${doc.numPages}`);
   const page=await abortable(doc.getPage(i),signal),unit=page.getViewport({scale:1});if(!Number.isFinite(unit.width*unit.height)||unit.width<=0||unit.height<=0)throw new Error('A PDF page has invalid dimensions.');
   const pageLinks=navigation?await navigation.pageLinks(page,unit):[];
   let extracted=null,laidOut=null,image=null,needsVisual=!reflow;
   if(reflow){
    extracted=await readPdfText(page,unit,signal,fn=>{cancelText=fn});checkAbort(signal);if(rangeFailure)throw rangeFailure;
    let operators=null;if(ocr){operators=await abortable(page.getOperatorList(),signal);checkAbort(signal);if(needsOcr(extracted,unit,operators,pdfjs.OPS)){ocrAttempts++;ocrSession??=createOcrSession(signal,label=>progress((autoChapters?30:5)+Math.round((autoChapters?60:85)*(i-1)/doc.numPages),`Page ${i} of ${doc.numPages} · ${label}`));const scan=await rasterForOcr(page,unit,pdfjs,signal);const data=await ocrSession.recognize(scan.blob,label=>progress((autoChapters?30:5)+Math.round((autoChapters?60:85)*(i-1)/doc.numPages),`Page ${i} of ${doc.numPages} · ${label}`));extracted=ocrText(data,scan.width,scan.height,scan.viewport,extracted);if(extracted.ocrUsed)ocrPages++;}}
    if(extracted.usable){
     operators??=await abortable(page.getOperatorList(),signal);checkAbort(signal);const fontNames={};
     for(const item of extracted.items)if(!fontNames[item.font]){fontNames[item.font]=extracted.styles[item.font]?.fontFamily||'';if(page.commonObjs.has(item.font)){const font=page.commonObjs.get(item.font);fontNames[item.font]+=(font.bold||font.black?' bold':'')+(font.italic?' italic':'');}}
     navigation?.attachText(extracted.items,pageLinks);laidOut=layoutPdfText(extracted,unit.width,fontNames);textPages++;needsVisual=extracted.unusual||hasPageVisuals(operators,pdfjs.OPS);
     if(language==='und'&&extracted.lang!=='und')language=extracted.lang;
    }else{imageOnlyPages++;needsVisual=true;}
   }
   if(needsVisual){
   const scale=Math.min(2,Math.sqrt(4e6/(unit.width*unit.height)),4096/unit.width,4096/unit.height);const viewport=page.getViewport({scale});
   // Keep readback and transform state deterministic across long WebKit conversions.
   const canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.floor(viewport.width));canvas.height=Math.max(1,Math.floor(viewport.height));const context=canvas.getContext('2d',{alpha:false,willReadFrequently:true});context.setTransform(1,0,0,1,0,0);
   const render=page.render({canvasContext:context,viewport,background:'rgb(255,255,255)',annotationMode:pdfjs.AnnotationMode.ENABLE});const stop=()=>render.cancel();signal.addEventListener('abort',stop,{once:true});
   try{await render.promise;}finally{signal.removeEventListener('abort',stop)}
   const encode=type=>new Promise((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(new Error('Your device couldn’t render this page. Try a smaller PDF.')),type,.9));
   // Keep crisp, lossless text pages when PNG is smaller; use quality JPEG for scans/photos.
   let blob=await encode('image/jpeg');const png=await encode('image/png');if(png.size<blob.size)blob=png;
   const extension=blob.type==='image/png'?'png':'jpg', mime=blob.type;
   const w=canvas.width,h=canvas.height;canvas.width=canvas.height=1;
   await archive.add(`EPUB/images/page-${i}.${extension}`,blob);
   image={w,h,extension,mime};manifest+=`<item id="image${i}" href="images/page-${i}.${extension}" media-type="${mime}"/>`;
   }
   const lang=reflow?extracted.lang:'en';let content;
   if(reflow){
    const caption=extracted.usable?('Page image reference: figures and original layout. '+(extracted.ocrUsed?'OCR text is included above; check it against this original image.':'Text inside this image is not made searchable by Folio.')):('No usable selectable text was found on this page. Its image is retained; '+(ocr?'English OCR did not find enough reliable text.':scanOcrOff));
    const imageHtml=image?`<figure><img src="images/page-${i}.${image.extension}" alt="${extracted.usable?'Visual reference':'Page image'} for source page ${i}"/><figcaption>${caption}</figcaption></figure>`:'';
    if(extracted.usable&&image)visualPages++;
    content=`<p class="source-page">Source page ${i}</p>${laidOut?.html||''}${imageHtml}${navigation?.fallbackLinks(pageLinks)||''}`;
   }else content=`<img src="images/page-${i}.${image.extension}" alt="Page ${i} of ${esc(title)}"/>${navigation?.overlays(pageLinks,unit)||''}`;
   const css=reflow?'body{font-family:serif;line-height:1.5;margin:5%}p{margin:0 0 .8em}h2{margin:1.2em 0 .5em}img{max-width:100%;height:auto}figure{margin:1em 0}figcaption,.source-page{font-family:sans-serif;font-size:.85em;color:#555}':'html,body{margin:0;padding:0;width:'+image.w+'px;height:'+image.h+'px}img{display:block;width:100%;height:100%}'+(navigation?'body{position:relative}.pdf-link{position:absolute;display:block;z-index:1}.pdf-link:focus{outline:3px solid #1265b5}':'');
   const xhtml=`<?xml version="1.0" encoding="UTF-8"?><html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" lang="${lang}" xml:lang="${lang}"><head><title>Page ${i}</title>${reflow?'':`<meta name="viewport" content="width=${image.w}, height=${image.h}"/>`}<style>${css}</style></head><body${navigation&&!reflow?` id="page-${i}"`:''}>${reflow?`<section id="page-${i}" aria-label="Source page ${i}">${content}</section>`:content}</body></html>`;
   if(reflow){const bytes=new Blob([xhtml]).size;markupBytes+=bytes;if(bytes>2*MiB||markupBytes>MAX_MARKUP_BYTES)throw new Error('The extracted EPUB text exceeds the per-page 2 MB or total 32 MB markup budget. Uncheck searchable text and automatic bookmarks, or split the PDF.');}
   await archive.add(`EPUB/page-${i}.xhtml`,xhtml);page.cleanup();
   manifest+=`<item id="page${i}" href="page-${i}.xhtml" media-type="application/xhtml+xml"/>`;
   spine+=`<itemref idref="page${i}"/>`;nav+=`<li><a href="page-${i}.xhtml">Page ${i}</a></li>`;await new Promise(r=>setTimeout(r,0));
  }
  progress(94,'Packaging every page into EPUB');if(signal.aborted)throw new DOMException('Cancelled','AbortError');
  const contents=navigation?.markup();
  await archive.add('EPUB/nav.xhtml',`<?xml version="1.0" encoding="UTF-8"?><html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" lang="en" xml:lang="en"><head><title>Contents</title></head><body><nav epub:type="toc" id="toc"><h1>${contents?navigation.title():'Contents'}</h1>${contents||`<ol>${nav}</ol>`}</nav><nav epub:type="page-list"><h2>Pages</h2><ol>${nav}</ol></nav></body></html>`);
  const uid='urn:uuid:'+crypto.randomUUID();
  await archive.add('EPUB/package.opf',`<?xml version="1.0" encoding="UTF-8"?><package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="book-id"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="book-id">${uid}</dc:identifier><dc:title>${esc(title)}</dc:title><dc:language>${reflow?language:'en'}</dc:language><meta property="dcterms:modified">${new Date().toISOString().replace(/\.\d+Z$/,'Z')}</meta><meta property="rendition:layout">${reflow?'reflowable':'pre-paginated'}</meta>${reflow?'':'<meta property="rendition:orientation">auto</meta><meta property="rendition:spread">none</meta>'}</metadata><manifest><item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>${manifest}</manifest><spine>${spine}</spine></package>`);
  if(reflow){
   const warnings=['Paragraphs, headings and reading order are inferred. Complex columns, tables, mathematics, rotated/vertical text and PDF font encodings may be imperfect. Leave the searchable-text option unchecked for the original page layout.'];
   if(ocr)warnings.push(`English OCR attempted on ${ocrAttempts} page(s), used on ${ocrPages}; existing native text was reused. Recognition can contain errors; original image references are retained. Other languages, handwriting and complex layouts are not reliable.`);
   if(navigation)warnings.push(navigation.note());
   if(imageOnlyPages)warnings.push(`${imageOnlyPages} page(s) had no usable selectable text and remain page images. Their text is not searchable; ${ocr?'English OCR was insufficient.':scanOcrOff}`);
   if(visualPages)warnings.push(`${visualPages} text page(s) include a page-image reference to retain detected figures or complex visuals. ${ocr?'Review any recognized text against these images.':'Text inside these images is not OCR’d.'}`);
   const notice=ocr?`English OCR: ${ocrPages} page(s) recognized; ${imageOnlyPages} remain image-only. Check recognition against the retained originals.`:!textPages?(autoChapters?'Chapter bookmarks were analyzed; scanned body text remains image-only because scan-text OCR is off.':'No searchable text was found. All pages remain images; OCR is not included.'):imageOnlyPages||visualPages?'Only extracted PDF text is searchable. Retained page images and figures are not OCR’d.':'';
   return {blob:archive.finish(),info:textPages?`${doc.numPages} pages · ${textPages} with extracted text · ${imageOnlyPages} image-only`:`${doc.numPages} pages · images only — not searchable`,notice,warnings};
  }
  return {blob:archive.finish(),info:`${doc.numPages} pages preserved · fixed-layout EPUB`,warnings:[...(navigation?[navigation.note()]:[]),'Pages are images. Text does not reflow, and is not searchable. Image resolution is limited to 4 megapixels per page.']};
 }catch(e){if(rangeFailure)throw rangeFailure;if(signal.aborted)throw new DOMException('Cancelled','AbortError');if(e.name==='PasswordException')throw new Error('This PDF is password protected. Open an unprotected copy you’re authorized to use. Folio doesn’t remove passwords.');throw e;}finally{ocrSession?.close();signal.removeEventListener('abort',cancel);await destroy();}
}
