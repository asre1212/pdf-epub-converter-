import assert from 'node:assert/strict';
import {BlobZip} from '../src/blob-zip.js';
import {MAX_OUTPUT} from '../src/limits.js';
const archive=new BlobZip(new AbortController().signal);archive.directory.length=65534;
await assert.rejects(()=>archive.add('next',''),/ZIP32 archive entry limit/);
const bounded=new BlobZip(new AbortController().signal);bounded.offset=MAX_OUTPUT-100;
await assert.rejects(()=>bounded.add('entry',new Uint8Array(100)),/256 MB output/);
console.log('PASS ZIP writer rejects format-entry overflow and counts output headers/directory before allocation.');
