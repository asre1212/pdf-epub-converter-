import {checkAbort,MiB,abortable} from './limits.js';
import {xmlText} from './pdf-text.js';
// A structural-byte budget, not a page/bookmark-count quota.
export async function importPdfNavigation(doc,signal,{source=true,generated=null}={}){
 let bytes=0,bookmarks=0,links=0,omitted=0;const destinations=new Map();
 const charge=n=>{bytes+=n;if(bytes>2*MiB)throw new Error('Source PDF navigation exceeds the 2 MB structural-byte budget. Uncheck linking or simplify its navigation.');};
 async function destination(value){
  checkAbort(signal);if(typeof value==='string'){if(value.length>4096){omitted++;return null;}if(destinations.has(value))return destinations.get(value);charge(value.length*2+64);const name=value;try{value=await abortable(doc.getDestination(name),signal)}catch{value=null;}const result=await destination(value);destinations.set(name,result);return result;}
  if(!Array.isArray(value)||!value.length)return null;let index;
  try{const ref=value[0];index=Number.isInteger(ref)?ref:ref&&Number.isInteger(ref.num)&&Number.isInteger(ref.gen)?await abortable(doc.getPageIndex(ref),signal):NaN;}catch{return null;}
  checkAbort(signal);return Number.isInteger(index)&&index>=0&&index<doc.numPages?{page:index+1,href:`page-${index+1}.xhtml#page-${index+1}`}:null;
 }
 const outline=[];const sourceOutline=source?await abortable(doc.getOutline(),signal):null;const stack=[{items:sourceOutline||[],out:outline,depth:0}],seen=new WeakSet();
 while(stack.length){checkAbort(signal);const frame=stack.pop();for(const item of frame.items){if(!item||typeof item!=='object'||seen.has(item))continue;seen.add(item);const title=String(item.title||'').replace(/\s+/g,' ').trim();charge(256+title.length*2);if(frame.depth>40)throw new Error('Source PDF navigation is nested too deeply. Uncheck linking or simplify its navigation.');
   const dest=await destination(item.dest);const children=[];let target=frame.out;
   if((dest||item.items?.length)&&title){const node={title: title.slice(0,2048),...(dest||{}),children};frame.out.push(node);target=children;bookmarks++;}else if(item.dest||item.url||item.action)omitted++;
   if(item.items?.length)stack.push({items:item.items,out:target,depth:frame.depth+1});
 }}
 const prune=nodes=>nodes.filter(n=>{n.children=prune(n.children);n.first=n.page||n.children[0]?.first||Infinity;n.last=Math.max(n.page||0,...n.children.map(c=>c.last||c.page||0));return n.href||n.children.length;}).sort((a,b)=>a.first-b.first);outline.splice(0,outline.length,...prune(outline));bookmarks=0;const count=nodes=>{for(const n of nodes){bookmarks++;count(n.children)}};count(outline);
 const importedPages=new Set(),importedTitles=new Set();const collect=nodes=>{for(const n of nodes){if(n.page)importedPages.add(n.page);importedTitles.add(n.title.toLowerCase().replace(/[^a-z0-9]/g,''));collect(n.children)}};collect(outline);let generatedCount=0;
 const insertGenerated=(nodes,node)=>{const parent=nodes.find(n=>n.children.length&&n.first<=node.page&&n.last>=node.page&&n.provenance!=='generated');if(parent)insertGenerated(parent.children,node);else nodes.push(node);nodes.sort((a,b)=>(a.first||a.page)-(b.first||b.page));};
 if(generated)for(const node of generated.nodes){if(importedPages.has(node.page)||importedTitles.has(node.title.toLowerCase().replace(/[^a-z0-9]/g,'')))continue;charge(512+node.title.length*2);insertGenerated(outline,node);importedPages.add(node.page);generatedCount++;}outline.sort((a,b)=>(a.first||a.page)-(b.first||b.page));
 // Restore source sibling/subtree order: each child array stays attached to its source parent.
 const toc=nodes=>'<ol>'+nodes.map(n=>`<li>${n.href?`<a href="${n.href}">${xmlText(n.title)}${n.provenance==='generated'?' (generated)':''}</a>`:`<span>${xmlText(n.title)}</span>`}${n.children.length?toc(n.children):''}</li>`).join('')+'</ol>';
 return{outline,title:()=>bookmarks?(generatedCount?'Source PDF bookmarks and generated chapters':'Source PDF bookmarks'):'Generated chapter bookmarks',markup:()=>outline.length?toc(outline):null,
  async pageLinks(page,viewport){const result=[];for(const annotation of (source?await abortable(page.getAnnotations({intent:'display'}),signal):[])){checkAbort(signal);if(annotation.subtype!=='Link')continue;charge(512);if(!annotation.dest){if(annotation.url||annotation.action||annotation.unsafeUrl)omitted++;continue;}const dest=await destination(annotation.dest);const rect=annotation.rect;
   if(!dest||!Array.isArray(rect)||rect.length!==4||!rect.every(Number.isFinite)){omitted++;continue;}const t=viewport.transform,points=[t[0]*rect[0]+t[2]*rect[1]+t[4],t[1]*rect[0]+t[3]*rect[1]+t[5],t[0]*rect[2]+t[2]*rect[3]+t[4],t[1]*rect[2]+t[3]*rect[3]+t[5]];const x=Math.max(0,Math.min(points[0],points[2])),y=Math.max(0,Math.min(points[1],points[3])),right=Math.min(viewport.width,Math.max(points[0],points[2])),bottom=Math.min(viewport.height,Math.max(points[1],points[3]));if(right<=x||bottom<=y){omitted++;continue;}
   result.push({...dest,x,y,w:right-x,h:bottom-y,label:`Go to source page ${dest.page}`,matched:false});links++;
  }
  for(const row of generated?.links.get(page.pageNumber)||[]){charge(512);if(result.some(a=>a.x<row.x+row.w&&a.x+a.w>row.x&&a.y<row.y+row.h&&a.y+a.h>row.y))continue;result.push({...row});}
  return result;},
  attachText(items,annotations){for(const item of items){const candidates=annotations.filter(a=>{const overlap=Math.max(0,Math.min(item.end,a.x+a.w)-Math.max(item.x,a.x));const cy=item.y-item.size*.4;return cy>=a.y-2&&cy<=a.y+a.h+2&&overlap>=Math.max(1,(item.end-item.x)*.7)});if(candidates.length===1){item.href=candidates[0].href;candidates[0].matched=true;}}},
  overlays(annotations,viewport){return annotations.map(a=>`<a class="pdf-link" href="${a.href}" aria-label="${xmlText(a.label)}" style="left:${100*a.x/viewport.width}%;top:${100*a.y/viewport.height}%;width:${100*a.w/viewport.width}%;height:${100*a.h/viewport.height}%"></a>`).join('');},
  fallbackLinks(annotations){const unique=new Map(annotations.filter(a=>!a.matched).map(a=>[a.href,a]));return unique.size?'<aside><p>Source page links</p><ul>'+[...unique.values()].map(a=>`<li><a href="${a.href}">${xmlText(a.label)}</a></li>`).join('')+'</ul></aside>':'';},
  note(){return `Imported ${bookmarks} source PDF bookmarks and ${links} internal links. Bookmark siblings follow physical page order; links use physical source pages, not printed page numbers.${omitted?' Unresolved, external or unsupported navigation was omitted.':''}${generated?' '+generated.note+' Imported destinations take priority; '+generatedCount+' generated entries were added after deduplication.':''}`;}
 };
}
