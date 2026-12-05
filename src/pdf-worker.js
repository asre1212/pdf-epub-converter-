import pdfMake from 'pdfmake/build/pdfmake.js';
import fonts from 'pdfmake/build/vfs_fonts.js';
pdfMake.addVirtualFileSystem(fonts);
self.onmessage=async({data})=>{try{const blob=await pdfMake.createPdf(data).getBlob();self.postMessage({blob});}catch(e){self.postMessage({error:e?.message||'PDF creation failed. Try a smaller EPUB.'});}};
