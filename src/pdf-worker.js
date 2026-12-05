import pdfMake from 'pdfmake/build/pdfmake.js';
import fonts from 'pdfmake/build/vfs_fonts.js';
import { MAX_OUTPUT } from './limits.js';
pdfMake.addVirtualFileSystem(fonts);
pdfMake.setUrlAccessPolicy(() => false);
self.onmessage = async ({ data }) => {
  try {
    const { definition, imageBlobs = {} } = data;
    definition.images = {}; definition.compress = true;
    for (const [key, blob] of Object.entries(imageBlobs)) {
      // Blob cloning shares immutable backing storage. Binary JPEG/PNG avoids base64 copies.
      definition.images[key] = new Uint8Array(await blob.arrayBuffer());
      delete imageBlobs[key];
    }
    self.postMessage({ progress: 84, label: 'Laying out text and images' });
    const stream = await pdfMake.createPdf(definition).getStream();
    self.postMessage({ progress: 94, label: 'Saving your compressed PDF' });
    const blob = await new Promise((resolve, reject) => {
      const parts = []; let size = 0, stopped = false;
      stream.on('data', chunk => {
        if (stopped) return;
        size += chunk.length;
        if (size > MAX_OUTPUT) {
          stopped = true; stream.destroy(); parts.length = 0;
          reject(new Error('The PDF exceeds the separate 256 MB output safety limit. Split the book first.'));
          return;
        }
        parts.push(new Blob([chunk]));
      });
      stream.on('end', () => { if (!stopped) resolve(new Blob(parts, { type: 'application/pdf' })); });
      stream.on('error', reject); stream.end();
    });
    self.postMessage({ blob });
  } catch (e) { self.postMessage({ error: e?.message || 'PDF creation failed. Try a smaller EPUB.' }); }
};
