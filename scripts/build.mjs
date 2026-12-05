import {build} from 'esbuild';
import {cp,mkdir,readFile,writeFile,readdir,rm} from 'node:fs/promises';
import {createHash} from 'node:crypto';
await rm('dist',{recursive:true,force:true}); await mkdir('dist/vendor',{recursive:true});
await cp('public','dist',{recursive:true});
await build({entryPoints:['src/app.js','src/pdf-worker.js'],outdir:'dist',bundle:true,format:'esm',target:['safari16.4','chrome110'],minify:true,legalComments:'linked'});
await cp('node_modules/pdfjs-dist/legacy/build/pdf.mjs','dist/vendor/pdf.mjs');
await cp('node_modules/pdfjs-dist/legacy/build/pdf.worker.mjs','dist/vendor/pdf.worker.mjs');
for(const dir of ['cmaps','standard_fonts','wasm']) await cp('node_modules/pdfjs-dist/'+dir,'dist/vendor/'+dir,{recursive:true});
await cp('node_modules/pdfjs-dist/LICENSE','dist/vendor/PDFJS-LICENSE');
await cp('node_modules/pdfmake/LICENSE','dist/vendor/PDFMAKE-LICENSE');
await cp('node_modules/fflate/LICENSE','dist/vendor/FFLATE-LICENSE');
async function list(dir='dist'){let out=[];for(const e of await readdir(dir,{withFileTypes:true})){const p=dir+'/'+e.name;if(e.isDirectory())out.push(...await list(p));else out.push(p);}return out;}
const files=(await list()).sort(); const hash=createHash('sha256'); for(const f of files)hash.update(await readFile(f)); const version=hash.digest('hex').slice(0,16);
let sw=await readFile('src/sw.js','utf8');sw=sw.replace('__VERSION__',version).replace('__ASSETS__',JSON.stringify(['./',...files.map(f=>'./'+f.slice(5))]));
await writeFile('dist/sw.js',sw); await writeFile('dist/build.json',JSON.stringify({version}));
console.log('Built',version,files.length,'offline assets');
