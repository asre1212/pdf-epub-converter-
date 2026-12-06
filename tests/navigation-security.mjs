import assert from'node:assert/strict';
import{importPdfNavigation}from'../src/pdf-nav.js';
const malicious='Chapter " <script>alert(1)</script> & onclick="bad';
const generated={nodes:[{title:malicious,page:2,href:'page-2.xhtml#page-2',children:[],provenance:'generated'}],links:new Map([[1,[{page:2,href:'page-2.xhtml#page-2',label:malicious,x:2,y:2,w:30,h:12}]]]),note:'generated'};
const nav=await importPdfNavigation({numPages:2},new AbortController().signal,{source:false,generated});
const rows=await nav.pageLinks({pageNumber:1},{width:100,height:100});const overlay=nav.overlays(rows,{width:100,height:100});assert.equal((overlay.match(/"/g)||[]).length,8);assert.match(overlay,/&quot;/);assert.match(overlay,/&lt;script&gt;/);assert.doesNotMatch(nav.markup(),/<script>/);assert.match(nav.fallbackLinks(rows),/&lt;script&gt;/);console.log('PASS navigation text/attribute escaping and internal-only computed hrefs');
