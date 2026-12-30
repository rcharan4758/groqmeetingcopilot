import { mkdir, copyFile } from 'node:fs/promises';
const src=new URL('../node_modules/@huggingface/transformers/dist/',import.meta.url);
const dst=new URL('../public/whisper-runtime/',import.meta.url);
await mkdir(dst,{recursive:true});
for(const file of ['transformers.min.js','ort-wasm-simd-threaded.jsep.mjs','ort-wasm-simd-threaded.jsep.wasm']) await copyFile(new URL(file,src),new URL(file,dst));
