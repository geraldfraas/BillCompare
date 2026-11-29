// Loads the engine (everything except ui.js) into a vm context, for tests.
import fs from 'node:fs'; import vm from 'node:vm'; import path from 'node:path'; import {fileURLToPath} from 'node:url';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
export function load(){
  const ctx=vm.createContext({console,Blob,Response,DecompressionStream,Uint8Array,Int32Array,Float64Array,Map,Set,WeakMap,JSON,Math});
  for(const f of ['layout','reader','model','myers','compare','plain','amend']) vm.runInContext(fs.readFileSync(path.join(root,'src',f+'.js'),'utf8'),ctx,{filename:f+'.js'});
  ctx.loadPDF=async file=>{ const u8=new Uint8Array(fs.readFileSync(file)); ctx.__u8=u8; return vm.runInContext('(async()=>{const pages=await PDFR.readAll(__u8);let m;try{m=extractModel(pages);}catch(e){m=extractPlain(pages);}return {m,pages};})()',ctx); };
  return ctx;
}
