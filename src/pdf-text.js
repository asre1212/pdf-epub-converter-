import { checkAbort, MiB } from './limits.js';
export const xmlText = value => String(value).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g,'\ufffd').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
const median = values => { const a=values.slice().sort((a,b)=>a-b);return a[Math.floor(a.length/2)]||12; };
const isCjk = c => /[\u2e80-\u9fff\uac00-\ud7af\uf900-\ufaff]/u.test(c||'');
function multiply(a,b){return[a[0]*b[0]+a[2]*b[1],a[1]*b[0]+a[3]*b[1],a[0]*b[2]+a[2]*b[3],a[1]*b[2]+a[3]*b[3],a[0]*b[4]+a[2]*b[5]+a[4],a[1]*b[4]+a[3]*b[5]+a[5]];}
export async function readPdfText(page,viewport,signal,setCancel=()=>{}){
 checkAbort(signal);
 const reader=page.streamTextContent({disableNormalization:false}).getReader();
 const items=[],styles={},encoder=new TextEncoder();let working=0,textBytes=0,lang='und',unusual=false;
 // Close an active text stream before the owning document terminates its worker.
 let closing=null;const close=reason=>closing??=(reader.cancel(reason).catch(()=>{}));
 const cancel=()=>close(new Error('Conversion cancelled'));
 setCancel(cancel);if(signal.aborted)cancel();
 try{while(true){checkAbort(signal);const {done,value}=await reader.read();if(done)break;
  Object.assign(styles,value.styles||{});if(value.lang&&/^[a-z]{2,8}(?:-[a-z0-9]{1,8})*$/i.test(value.lang))lang=value.lang;
  for(const item of value.items||[]){if(typeof item.str!=='string'||!item.str.trim())continue;
   working+=192+item.str.length*2;if(working>8*MiB)throw new Error('A PDF page exceeds the 8 MB text-working budget. Uncheck searchable text and automatic bookmarks, or split the PDF.');
   textBytes+=encoder.encode(xmlText(item.str)).byteLength;if(textBytes>2*MiB)throw new Error('A PDF page exceeds the 2 MB extracted-text markup budget. Uncheck searchable text and automatic bookmarks, or split the PDF.');
   const t=multiply(viewport.transform,item.transform);const size=Math.max(1,Math.hypot(t[2],t[3])||item.height||12);
   if(Math.abs(t[1])>Math.abs(t[0])*.15||styles[item.fontName]?.vertical)unusual=true;
   items.push({text:item.str.replace(/[\r\n\t\f]/g,' ').replace(/[\u0000-\u0008\u000b\u000e-\u001f]/g,'\ufffd'),x:t[4],y:t[5],end:t[4]+Math.abs(item.width*viewport.scale),size,font:item.fontName,dir:item.dir||'ltr',eol:!!item.hasEOL});
  }
 }}catch(error){
  // A budget/parser error must stop a still-producing stream before document teardown.
  // Abort itself is already owned by the document task, so do not cancel it twice.
  if(!signal.aborted)await close(error);throw error;
 }finally{setCancel(null);reader.releaseLock();}
 checkAbort(signal);
 const text=items.map(i=>i.text).join('');const useful=(text.match(/[\p{L}\p{N}]/gu)||[]).length;
 const bad=(text.match(/[\ufffd\ue000-\uf8ff]/gu)||[]).length;
 return{items,styles,lang,unusual:unusual||bad>0,usable:useful>0&&bad<=Math.max(1,useful*.15)};
}
function addRun(runs,text,style){if(!text)return;const last=runs.at(-1);if(last&&last.bold===style.bold&&last.italic===style.italic&&last.href===style.href)last.text+=text;else runs.push({text,...style});}
function lineRuns(line,fontNames){
 const rtl=line.items.filter(i=>i.dir==='rtl').length>line.items.length/2;const items=line.items.slice().sort((a,b)=>rtl?b.x-a.x:a.x-b.x);const runs=[];let previous=null;
 for(const item of items){const family=fontNames[item.font]||'';const style={href:item.href,bold:/bold|black|heavy|demi/i.test(family),italic:/italic|oblique/i.test(family)};
  let text=item.text.replace(/\s+/g,' ');if(previous){const gap=rtl?previous.x-item.end:item.x-previous.end;const before=runs.at(-1)?.text||'';
   if(!/\s$/.test(before)&&!/^\s/.test(text)&&gap>Math.min(previous.size,item.size)*.12&&!(isCjk(before.at(-1))&&isCjk(text[0])&&gap<item.size*.6))addRun(runs,' ',{});
  }addRun(runs,text,style);previous=item;
 }
 if(runs.length){runs[0].text=runs[0].text.trimStart();runs.at(-1).text=runs.at(-1).text.trimEnd();}
 return{runs,rtl,text:runs.map(r=>r.text).join('')};
}
function renderedRuns(runs){return runs.map(r=>{let s=xmlText(r.text);if(r.italic)s='<em>'+s+'</em>';if(r.bold)s='<strong>'+s+'</strong>';if(r.href)s='<a href="'+r.href+'">'+s+'</a>';return s;}).join('');}
export function layoutPdfText(extracted,width,fontNames={}){
 if(!extracted.usable)return{html:'',columns:false};
 const rows=[];const sorted=extracted.items.slice().sort((a,b)=>a.y-b.y||a.x-b.x);
 for(const item of sorted){let row=rows.at(-1);if(!row||Math.abs(row.y-item.y)>Math.max(1,Math.min(row.size,item.size)*.3)){row={y:item.y,size:item.size,items:[]};rows.push(row);}row.items.push(item);}
 const lines=[];
 for(const row of rows){const ordered=row.items.sort((a,b)=>a.x-b.x);let segment=[];const flush=()=>{if(!segment.length)return;const l={x:Math.min(...segment.map(i=>i.x)),end:Math.max(...segment.map(i=>i.end)),y:row.y,size:median(segment.map(i=>i.size)),items:segment};Object.assign(l,lineRuns(l,fontNames));lines.push(l);segment=[];};
  for(const item of ordered){const prev=segment.at(-1);if(prev&&item.x-prev.end>Math.max(item.size*2.2,width*.06))flush();segment.push(item);}flush();
 }
 // Detect a clear two-column gutter, while retaining full-width headings between column bands.
 const left=lines.filter(l=>l.x<width*.4&&l.end<width*.59&&l.text.length>12),right=lines.filter(l=>l.x>width*.4&&l.text.length>12);
 let ordered=lines.slice().sort((a,b)=>a.y-b.y||a.x-b.x),columns=false;
 if(left.length>=3&&right.length>=3){const lEdge=median(left.map(l=>l.end)),rEdge=median(right.map(l=>l.x));if(rEdge-lEdge>width*.035){const gutter=(lEdge+rEdge)/2;columns=true;ordered=[];let band=[];const majorityRtl=lines.filter(l=>l.rtl).length>lines.length/2;
  const flush=()=>{const a=band.filter(l=>l.end<=gutter).sort((a,b)=>a.y-b.y),b=band.filter(l=>l.x>=gutter).sort((a,b)=>a.y-b.y);ordered.push(...(majorityRtl?[...b,...a]:[...a,...b]));band=[];};
  for(const line of lines.slice().sort((a,b)=>a.y-b.y||a.x-b.x)){if(line.x<gutter&&line.end>gutter){flush();ordered.push(line);}else band.push(line);}flush();
 }}
 const bodySize=median(lines.filter(l=>l.text.length>15).map(l=>l.size));let html='',paragraph=null;
 const flush=()=>{if(!paragraph)return;html+=`<p dir="${paragraph.rtl?'rtl':'ltr'}">${renderedRuns(paragraph.runs)}</p>`;paragraph=null;};
 for(const line of ordered){if(!line.text.trim())continue;const heading=line.size>=bodySize*1.3&&line.size>=bodySize+2&&line.text.length<160;
  if(heading){flush();html+=`<h2 dir="${line.rtl?'rtl':'ltr'}">${renderedRuns(line.runs)}</h2>`;continue;}
  if(paragraph){const prev=paragraph.last;const continuation=line.y>prev.y&&line.y-prev.y<=Math.max(prev.size,line.size)*1.65&&Math.abs(line.x-prev.x)<Math.max(prev.size,line.size)*.8&&line.rtl===paragraph.rtl;
   if(!continuation)flush();
  }
  if(!paragraph)paragraph={runs:[],last:line,rtl:line.rtl};else{const before=paragraph.runs.at(-1)?.text||'';const first=line.runs[0]?.text||'';if(before.endsWith('\u00ad'))paragraph.runs.at(-1).text=before.slice(0,-1);else if(!/[-\u2010]$/.test(before)&&!(isCjk(before.at(-1))&&isCjk(first[0])))addRun(paragraph.runs,' ',{});}
  for(const run of line.runs)addRun(paragraph.runs,run.text,run);paragraph.last=line;
 }flush();return{html,columns};
}
export function hasPageVisuals(operatorList,ops){
 const names=['paintImageXObject','paintInlineImageXObject','paintImageMaskXObject','paintImageXObjectRepeat','paintImageMaskXObjectRepeat','paintImageMaskXObjectGroup','paintSolidColorImageMask','constructPath','stroke','closeStroke','fill','eoFill','fillStroke','eoFillStroke','shadingFill','paintFormXObjectBegin'];
 const visual=new Set(names.map(n=>ops[n]).filter(n=>n!==undefined));return operatorList.fnArray.some(fn=>visual.has(fn));
}
