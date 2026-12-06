export const MiB = 1024 * 1024;
export const MAX_FILE = 500 * MiB;
export const MAX_OUTPUT = 256 * MiB;
export const MAX_IMAGE_BYTES = 96 * MiB;
export const MAX_MARKUP_BYTES = 32 * MiB;
export const MAX_LAYOUT_BYTES = 32 * MiB;
export function checkInput(file) {
  if (!file || file.size > MAX_FILE) throw new Error('Choose a file up to 500 MB. Split larger books or PDFs first.');
  if (!file.size) throw new Error('That file is empty. Choose a PDF or EPUB with content.');
}
export function checkAbort(signal) {
  if (signal?.aborted) throw new DOMException('Conversion cancelled', 'AbortError');
}
export const yieldTask = () => new Promise(resolve => setTimeout(resolve, 0));

// Some PDF.js metadata/operator promises do not settle after document destruction.
// Reject the caller on abort while the owning document still performs normal teardown.
export function abortable(promise,signal){
 return new Promise((resolve,reject)=>{const cleanup=()=>signal.removeEventListener('abort',cancel);const cancel=()=>{cleanup();reject(new DOMException('Conversion cancelled','AbortError'));};Promise.resolve(promise).then(value=>{cleanup();resolve(value)},error=>{cleanup();reject(error)});if(signal.aborted)cancel();else signal.addEventListener('abort',cancel,{once:true});});
}
