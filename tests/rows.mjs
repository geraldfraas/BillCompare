import {load} from './load.mjs'; import vm from 'node:vm'; import fs from 'node:fs';
const c=load(); c.__u8=new Uint8Array(fs.readFileSync(process.argv[2]));
const pages=await vm.runInContext('PDFR.readAll(__u8)',c);
for(const pg of pages){const rows=[];for(const ch of pg.chars.slice().sort((a,b)=>a.top-b.top||a.x0-b.x0)){const r=rows[rows.length-1];if(r&&Math.abs(r.top-ch.top)<1)r.t+=ch.text;else rows.push({top:Math.round(ch.top),t:ch.text,x:Math.round(ch.x0)});}
 console.log(rows.map(r=>r.top+' '+r.x+' '+r.t).join('\n'));}
