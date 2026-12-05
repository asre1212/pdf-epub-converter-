import {unzipSync, strFromU8} from 'fflate';
const fail=m=>{throw new Error(m)};
export const MAX_FILE=30*1024*1024;
const MAX_EXPANDED=100*1024*1024;
function crc32(a){let c=0xffffffff;for(const b of a){c^=b;for(let j=0;j<8;j++)c=c>>>1^(c&1?0xedb88320:0)}return (c^0xffffffff)>>>0;}
export function inspectZip(bytes){
 const v=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength); let end=-1;
 for(let i=bytes.length-22;i>=Math.max(0,bytes.length-65557);i--)if(v.getUint32(i,true)===0x06054b50&&i+22+v.getUint16(i+20,true)===bytes.length){end=i;break;}
 if(end<0)fail('This EPUB is incomplete or has an invalid ZIP archive.');
 const count=v.getUint16(end+10,true),start=v.getUint32(end+16,true),size=v.getUint32(end+12,true);
 if(v.getUint16(end+4,true)||v.getUint16(end+6,true)||v.getUint16(end+8,true)!==count||count===65535||start+size!==end||count>2000)fail('This EPUB uses an unsupported or oversized ZIP archive.');
 let pos=start,total=0;const entries=new Map();
 for(let i=0;i<count;i++){
  if(pos+46>end||v.getUint32(pos,true)!==0x02014b50)fail('Invalid EPUB archive directory.');
  const flags=v.getUint16(pos+8,true),method=v.getUint16(pos+10,true),crc=v.getUint32(pos+16,true),packed=v.getUint32(pos+20,true),length=v.getUint32(pos+24,true),nl=v.getUint16(pos+28,true),xl=v.getUint16(pos+30,true),cl=v.getUint16(pos+32,true),local=v.getUint32(pos+42,true);
  if(pos+46+nl+xl+cl>end||local+30>start)fail('Invalid EPUB archive entry.');
  const name=strFromU8(bytes.subarray(pos+46,pos+46+nl));
  if(!name||name.length>500||name.includes('\\')||name.startsWith('/')||name.split('/').some(s=>s==='..'||s==='.')||/[\x00-\x1f]/.test(name)||entries.has(name))fail('Unsafe or duplicate paths in EPUB archive.');
  if(flags&1)fail('This EPUB archive is encrypted. DRM and password protection aren’t supported.');
  if(![0,8].includes(method)||length>30*1024*1024||(length>1024*1024&&length>Math.max(1,packed)*250))fail('An EPUB entry exceeds safe decompression limits.');
  total+=length;if(total>MAX_EXPANDED)fail('This EPUB expands beyond the 100 MB safety limit. Try a smaller book.');
  if(v.getUint32(local,true)!==0x04034b50||v.getUint16(local+8,true)!==method||v.getUint16(local+6,true)!==flags)fail('Inconsistent EPUB archive headers.');
  const localN=v.getUint16(local+26,true),localX=v.getUint16(local+28,true),body=local+30+localN+localX;
  if(body+packed>start||strFromU8(bytes.subarray(local+30,local+30+localN))!==name)fail('Invalid EPUB archive data.');
  entries.set(name,{length,crc});pos+=46+nl+xl+cl;
 }
 if(pos!==end)fail('Invalid EPUB archive directory length.');
 return entries;
}
function xml(s,label){
 if(/<!ENTITY|<!DOCTYPE[^>]*\[/i.test(s))fail(label+' contains unsupported XML entities.');
 // Common EPUB 2 XHTML declarations are removed, never resolved over the network.
 s=s.replace(/<!DOCTYPE[^>]*>/gi,'').replace(/&([a-z][a-z0-9]+);/gi,(all,name)=>{
  if(['amp','lt','gt','quot','apos'].includes(name))return all;
  const text=new DOMParser().parseFromString(all,'text/html').body.textContent;
  return text===all?all:Array.from(text,c=>'&#'+c.codePointAt(0)+';').join('');
 });
 const d=new DOMParser().parseFromString(s,'application/xml');if(d.getElementsByTagName('parsererror').length)fail(label+' contains malformed XML.');return d;
}
const elements=(d,name)=>Array.from(d.getElementsByTagNameNS('*',name));
export function resolvePath(base,ref){
 let raw;try{raw=decodeURIComponent(ref.split('#')[0].split('?')[0])}catch{fail('Invalid encoded EPUB path.');}
 if(/^[\s/\\]|[\x00-\x1f\\]|^[a-z][a-z0-9+.-]*:/i.test(raw))fail('Remote or unsafe EPUB asset reference.');
 const parts=base.split('/').slice(0,-1);for(const p of raw.split('/')){if(p==='..'){if(!parts.length)fail('EPUB path leaves its archive.');parts.pop()}else if(p&&p!=='.')parts.push(p);}
 return parts.join('/');
}
const tick=()=>new Promise(r=>setTimeout(r,0));
function abort(signal){if(signal.aborted)throw new DOMException('Conversion cancelled','AbortError')}
export async function epubToDefinition(bytes,title,signal,progress){
 const meta=inspectZip(bytes);progress(4,'Checking EPUB archive');await tick();abort(signal);
 const zip=unzipSync(bytes);for(const [name,m] of meta){const data=zip[name];if(!data||data.length!==m.length||crc32(data)!==m.crc)fail('The EPUB archive is damaged (checksum mismatch).');}
 const read=(name,limit=2*1024*1024)=>{if(!zip[name])fail('Missing EPUB file: '+name);if(zip[name].length>limit)fail('An EPUB text file exceeds the 2 MB safety limit.');return strFromU8(zip[name]);};
 if(!zip.mimetype||strFromU8(zip.mimetype)!=='application/epub+zip')fail('This ZIP file is not a valid EPUB book.');
 if(zip['META-INF/encryption.xml']){const e=xml(read('META-INF/encryption.xml'),'Encryption metadata');for(const method of elements(e,'EncryptionMethod')){if(!['http://www.idpf.org/2008/embedding','http://ns.adobe.com/pdf/enc#RC'].includes(method.getAttribute('Algorithm')))fail('This EPUB has DRM or encrypted content. Use an unprotected copy from its publisher.');}}
 const container=xml(read('META-INF/container.xml'),'EPUB container');const root=elements(container,'rootfile')[0];if(!root)fail('This EPUB has no package document.');
 const opfPath=resolvePath('',root.getAttribute('full-path')||''); const opf=xml(read(opfPath),'EPUB package');const pkg=elements(opf,'package')[0];if(!pkg||!/^([23])\./.test(pkg.getAttribute('version')||''))fail('Only EPUB 2 and EPUB 3 are supported.');
 const manifest=new Map();for(const it of elements(opf,'item')){const id=it.getAttribute('id');if(!id||manifest.has(id))fail('Invalid EPUB manifest IDs.');manifest.set(id,{path:resolvePath(opfPath,it.getAttribute('href')||''),type:it.getAttribute('media-type')});}
 const spine=elements(opf,'itemref');if(!spine.length||spine.length>500)fail('The EPUB reading order is missing or too large.');
 const bookTitle=elements(opf,'title')[0]?.textContent?.trim()||title;
 const warnings=new Set(['Publisher CSS, embedded fonts, and complex layouts are simplified.']);let textCount=0,imageCount=0;const content=[];const imageCache=new Map();
 const resource=async(path)=>{
  if(imageCache.has(path))return imageCache.get(path);
  const data=zip[path];if(!data)fail('An embedded image is missing: '+path);
  const signature=Array.from(data.slice(0,12));let mime=signature[0]===137&&signature[1]===80?'image/png':signature[0]===255&&signature[1]===216?'image/jpeg':String.fromCharCode(...signature.slice(0,3))==='GIF'?'image/gif':String.fromCharCode(...signature.slice(0,4))==='RIFF'&&String.fromCharCode(...signature.slice(8,12))==='WEBP'?'image/webp':null;
  if(!mime){warnings.add('SVG and other unsupported images were omitted.');return null;}
  // Read raster dimensions before allocating a decoder/canvas.
  const dv=new DataView(data.buffer,data.byteOffset,data.byteLength);let w=0,h=0;
  try{if(mime==='image/png'){w=dv.getUint32(16);h=dv.getUint32(20)}else if(mime==='image/gif'){w=dv.getUint16(6,true);h=dv.getUint16(8,true)}else if(mime==='image/jpeg'){let p=2;while(p+9<data.length){if(data[p++]!==255)continue;const marker=data[p++];if([0xc0,0xc1,0xc2,0xc3,0xc5,0xc6,0xc7,0xc9,0xca,0xcb,0xcd,0xce,0xcf].includes(marker)){h=dv.getUint16(p+3);w=dv.getUint16(p+5);break;}const len=dv.getUint16(p);if(len<2)break;p+=len;}}else{const code=String.fromCharCode(...data.slice(12,16));if(code==='VP8X'){w=1+(data[24]|data[25]<<8|data[26]<<16);h=1+(data[27]|data[28]<<8|data[29]<<16)}else if(code==='VP8 '){w=dv.getUint16(26,true)&16383;h=dv.getUint16(28,true)&16383}else if(code==='VP8L'){const b=dv.getUint32(21,true);w=(b&16383)+1;h=(b>>>14&16383)+1;}}}catch{fail('An embedded image is damaged.');}
  if(!w||!h||w*h>16e6||w>16000||h>16000)fail('An embedded image exceeds the safe 16 megapixel limit or has invalid dimensions.');
  const url=URL.createObjectURL(new Blob([data],{type:mime}));try{const im=new Image();im.src=url;await im.decode();abort(signal);const scale=Math.min(1,2000/Math.max(w,h));const canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(w*scale));canvas.height=Math.max(1,Math.round(h*scale));const ctx=canvas.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(im,0,0,canvas.width,canvas.height);const value=canvas.toDataURL('image/jpeg',.9);canvas.width=canvas.height=1;imageCache.set(path,value);return value;}finally{URL.revokeObjectURL(url)}
 };
 const blocks=new Set(['p','div','section','article','h1','h2','h3','h4','h5','h6','blockquote','pre','ul','ol','li','table','tr','td','th','figure','figcaption','dl','dt','dd','hr']);
 const skip=new Set(['script','style','head','iframe','object','embed','audio','video','canvas','form','input','button','textarea','select','noscript','template']);
 for(let i=0;i<spine.length;i++){
  abort(signal);const item=manifest.get(spine[i].getAttribute('idref'));if(!item)fail('The EPUB reading order points to a missing chapter.');
  if(!['application/xhtml+xml','text/html'].includes(item.type))fail('A reading-order item is not a supported XHTML chapter.');
  const d=xml(read(item.path),'Chapter '+(i+1));const body=elements(d,'body')[0];if(!body)fail('An EPUB chapter has no body.');
  let runs=[],blockStyle={};const flush=()=>{if(runs.some(r=>r.text.trim())){content.push({text:runs,margin:[0,0,0,8],...blockStyle});}runs=[];};
  async function walk(n,style={},depth=0){
   if(depth>80)fail('An EPUB chapter is nested too deeply.');
   if(n.nodeType===3){let t=n.textContent.replace(/\s+/g,' ');textCount+=t.length;if(textCount>2e6)fail('The EPUB contains too much text for this device (2 million character limit).');if(/[^\u0000-\u052f\u1e00-\u1eff\u2000-\u206f\u20a0-\u20cf\u2100-\u214f\u2190-\u22ff\ufb00-\ufb06]/u.test(t))warnings.add('This book contains characters outside the bundled font’s usual coverage. Check the PDF for missing glyphs or script layout.');runs.push({text:t,...style});return;}
   if(n.nodeType!==1)return;const tag=n.localName.toLowerCase();if(skip.has(tag)){if(['script','iframe','object'].includes(tag))warnings.add('Active book content was removed.');return;}
   if(tag==='svg'){warnings.add('SVG illustrations were omitted.');return;}
   if(tag==='img'||tag==='image'){
    flush();const ref=n.getAttribute('src')||n.getAttribute('href')||n.getAttribute('xlink:href');if(!ref)return;
    if(/^(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(ref)){warnings.add('Remote and data-URL images were omitted; nothing was fetched.');return;}
    const data=await resource(resolvePath(item.path,ref));if(data){if(++imageCount>400)fail('The EPUB exceeds the 400 image safety limit.');content.push({image:data,fit:[499,700],margin:[0,5,0,12]});}return;
   }
   if(tag==='br'){runs.push({text:'\n',...style});return;}
   const isBlock=blocks.has(tag);const oldBlock=blockStyle;if(isBlock)flush();
   const next={...style};const inline=n.getAttribute('style')||'';
   if(['b','strong','th'].includes(tag)||/font-weight\s*:\s*(bold|[6-9]00)/i.test(inline))next.bold=true;
   if(['i','em'].includes(tag)||/font-style\s*:\s*italic/i.test(inline))next.italics=true;
   if(['u'].includes(tag))next.decoration='underline';if(['s','del'].includes(tag))next.decoration='lineThrough';
   if(/^h[1-6]$/.test(tag)){next.bold=true;next.fontSize=[25,21,17,15,13,12][+tag[1]-1];blockStyle={margin:[0,12,0,9]};}
   if(tag==='blockquote')blockStyle={margin:[18,4,10,10],color:'#555555'};
   if(tag==='li'){const parent=n.parentNode;const siblings=Array.from(parent.children).filter(x=>x.localName==='li');runs.push({text:parent.localName==='ol'?`${siblings.indexOf(n)+1}. `:'• '});}
   if(tag==='td'||tag==='th')runs.push({text:'  '});
   if(tag==='hr')content.push({canvas:[{type:'line',x1:0,y1:0,x2:499,y2:0,lineWidth:.5,lineColor:'#bbbbbb'}],margin:[0,8,0,12]});
   for(const c of n.childNodes)await walk(c,next,depth+1);
   if(isBlock){flush();blockStyle=oldBlock;}
  }
  const before=content.length;await walk(body);flush();
  if(content.length>before&&before>0)content[before].pageBreak='before';
  progress(10+Math.round(65*(i+1)/spine.length),`Reading chapter ${i+1} of ${spine.length}`);await tick();
 }
 if(!content.length)fail('No supported text or images were found in this EPUB.');
 return {definition:{info:{title:bookTitle,creator:'Folio · local conversion'},pageSize:'A4',pageMargins:[48,48,48,48],defaultStyle:{font:'Roboto',fontSize:11,lineHeight:1.25},content},warnings:[...warnings],chapters:spine.length,images:imageCount};
}
