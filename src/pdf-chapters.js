import {readPdfText} from './pdf-text.js';
import {needsOcr,ocrText,rasterForOcr} from './ocr.js';
import {checkAbort,MiB,abortable} from './limits.js';
const norm=s=>s.normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,'');
const median=a=>{const b=a.slice().sort((a,b)=>a-b);return b[Math.floor(b.length/2)]||12;};
const numbers={one:1,two:2,three:3,four:4,five:5,six:6,seven:7,eight:8,nine:9,ten:10,eleven:11,twelve:12,thirteen:13,fourteen:14,fifteen:15,sixteen:16,seventeen:17,eighteen:18,nineteen:19,twenty:20};
function numeral(s){if(/^\d+$/.test(s)){const n=Number(s);return Number.isSafeInteger(n)&&n>0?n:null;}if(numbers[s.toLowerCase()])return numbers[s.toLowerCase()];if(!/^[ivxlcdm]+$/i.test(s))return null;const values={i:1,v:5,x:10,l:50,c:100,d:500,m:1000};let n=0;const a=s.toLowerCase();for(let i=0;i<a.length;i++)n+=values[a[i]]<(values[a[i+1]]||0)?-values[a[i]]:values[a[i]];return n>0?n:null;}
function chapterKey(text){const m=text.trim().match(/^(chapter|part|book|section)\s+([a-z]+|\d+)\b/i);if(m){let n=numeral(m[2]);const rest=text.trim().slice(m[0].length);if(/^\.\d/.test(rest))return null;const compound=rest.match(/^[- ]+(one|two|three|four|five|six|seven|eight|nine)\b/i);if(m[2].toLowerCase()==='twenty'&&compound)n+=numbers[compound[1].toLowerCase()];return n?m[1].toLowerCase()+':'+n:null;}return /^(preface|foreword|introduction|appendix)(?:\s*[a-z0-9ivx]+)?$/i.test(text.trim())?norm(text):null;}
export function chapterLines(text,width,splitGaps=true){
 const rows=[];for(const i of text.items.slice().sort((a,b)=>a.y-b.y||a.x-b.x)){let row=rows.at(-1);if(!row||Math.abs(row.y-i.y)>Math.max(1,Math.min(row.size,i.size)*.4)){row={y:i.y,size:i.size,items:[]};rows.push(row);}row.items.push(i);}
 const lines=[];for(const row of rows){let a=[];const flush=()=>{if(!a.length)return;const x=Math.min(...a.map(i=>i.x)),end=Math.max(...a.map(i=>i.end)),size=median(a.map(i=>i.size));lines.push({text:a.map(i=>i.text).join(' ').replace(/\s+/g,' ').trim(),x,end,y:row.y,size,confidence:median(a.map(i=>i.confidence??100))});a=[];};for(const item of row.items.sort((a,b)=>a.x-b.x)){if(splitGaps&&a.length&&item.x-a.at(-1).end>width*.08)flush();a.push(item);}flush();}return lines;
}
// A bounded discovery pass retains only heading/TOC evidence, never full document text/images.
export async function discoverChapters(doc,pdfjs,signal,progress,setCancel,getOcr){
 const candidates=[],tocRows=[];let bytes=0,ocrPages=0,unmatched=0;
 const charge=n=>{bytes+=n;if(bytes>2*MiB)throw new Error('Generated chapter evidence exceeds the 2 MB navigation-byte budget. Uncheck automatic bookmarks or split the book.');};
 for(let pageNumber=1;pageNumber<=doc.numPages;pageNumber++){
  checkAbort(signal);progress(3+Math.round(23*(pageNumber-1)/doc.numPages),`Finding chapter headings · page ${pageNumber} of ${doc.numPages}`);const page=await abortable(doc.getPage(pageNumber),signal),unit=page.getViewport({scale:1});if(!Number.isFinite(unit.width*unit.height)||unit.width<=0||unit.height<=0)throw new Error('A PDF page has invalid dimensions.');let text=await readPdfText(page,unit,signal,setCancel),usedOcr=false;
  const chars=text.items.reduce((n,i)=>n+i.text.length,0),area=text.items.reduce((n,i)=>n+Math.max(0,i.end-i.x)*i.size,0)/(unit.width*unit.height);if(!text.usable||chars<200||area<.02){const ops=await abortable(page.getOperatorList(),signal);checkAbort(signal);if(needsOcr(text,unit,ops,pdfjs.OPS)){
   const session=getOcr();const recognize=async fraction=>{const scan=await rasterForOcr(page,unit,pdfjs,signal,{fraction});const data=await session.recognize(scan.blob,label=>progress(3+Math.round(23*(pageNumber-1)/doc.numPages),`Finding chapters · page ${pageNumber} · ${label}`));return ocrText(data,scan.width,scan.height,scan.viewport,text);};
   text=await recognize(.6);usedOcr=true;ocrPages++;if(chapterLines(text,unit.width).some(l=>/^(?:table of )?contents$/i.test(l.text)))text=await recognize(1);
  }}
  let lines=chapterLines(text,unit.width);const isContents=lines.some(l=>/^(?:table of )?contents$/i.test(l.text));if(isContents)lines=chapterLines(text,unit.width,false);const body=median(lines.filter(l=>l.text.length>30).map(l=>l.size));
  if(isContents){for(const line of lines){const match=line.text.match(/^(.{3,130}?)\s*(?:\.{2,}\s*|\s+)([ivxlcdm]+|\d+)\s*$/i);if(!match)continue;const printed=numeral(match[2]);if(!printed)continue;const title=match[1].replace(/[.\s]+$/,'').trim();charge(512+title.length*2);tocRows.push({title,key:chapterKey(title),printed,roman:/^[ivxlcdm]+$/i.test(match[2]),source:pageNumber,x:Math.max(0,line.x-3),y:Math.max(0,line.y-line.size*1.3),w:Math.min(unit.width-line.x,line.end-line.x+8),h:line.size*1.8});}}
  else for(const line of lines){const key=chapterKey(line.text);if(!key||line.text.length>160||line.y>unit.height*.65||line.confidence<75||/\.{2,}/.test(line.text))continue;const prominent=line.size>=body*1.22||(lines.length<=3&&line.size>=body)||(/^[A-Z\d\s:—–.-]+$/.test(line.text)&&line.y>unit.height*.14&&line.size>=body);if(!prominent)continue;charge(512+line.text.length*2);candidates.push({title:line.text,page:pageNumber,href:`page-${pageNumber}.xhtml#page-${pageNumber}`,children:[],key,size:line.size,ocr:usedOcr,provenance:'generated'});}
  page.cleanup();await new Promise(r=>setTimeout(r,0));
 }
 // Repeated running headings are ambiguous unless a single much larger title stands out.
 const groups=new Map();for(const c of candidates){const key=norm(c.title);if(!groups.has(key))groups.set(key,[]);groups.get(key).push(c);}const nodes=[];
 for(const group of groups.values()){group.sort((a,b)=>b.size-a.size);if(group.length===1||group[0].size>group[1].size*1.3)nodes.push(group[0]);else unmatched+=group.length;}
 nodes.sort((a,b)=>a.page-b.page);const matches=[];
 for(const row of tocRows){const found=nodes.filter(n=>norm(n.title)===norm(row.title)||(row.key&&n.key===row.key));if(found.length===1&&found[0].page!==row.source)matches.push({...row,target:found[0],offset:found[0].page-row.printed});else unmatched++;}
 const links=new Map();let linked=0;for(const row of matches){const consistent=matches.filter(r=>r.roman===row.roman&&r.offset===row.offset).length>=2;if(!consistent){unmatched++;continue;}if(!links.has(row.source))links.set(row.source,[]);links.get(row.source).push({page:row.target.page,href:row.target.href,x:row.x,y:row.y,w:row.w,h:row.h,label:`${row.title} · source page ${row.target.page}`,matched:false});linked++;}
 return{nodes,links,note:`Generated ${nodes.length} high-confidence chapter bookmarks; ${linked} printed/scanned contents links verified against unique headings and consistent physical-page offsets. English OCR inspected ${ocrPages} candidate page(s). ${unmatched?`${unmatched} repeated, unmatched or ambiguous items were skipped.`:''}`};
}
