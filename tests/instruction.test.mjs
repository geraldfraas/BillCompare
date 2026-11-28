// LB89 (3-line summary, tall cover) and AM1024 ("1. Strike section 1.", an amendment to committee amendment AM701). Needs the PDFs in $BILLS2 (default /tmp).
import {load} from './load.mjs'; import vm from 'node:vm'; import fs from 'node:fs'; import assert from 'node:assert/strict';
const d=process.env.BILLS2||'/tmp';
if(!fs.existsSync(d+'/LB89.pdf')||!fs.existsSync(d+'/AM1024.pdf')){console.log('skipped: LB89.pdf / AM1024.pdf not found in '+d);process.exit(0);}
const c=load(); const a=await c.loadPDF(d+'/LB89.pdf'), b=await c.loadPDF(d+'/AM1024.pdf'); c.A=a.m; c.B=b.m;
const ok=(n,f)=>{try{f();console.log('ok  ',n);}catch(e){console.log('FAIL',n,'\n    ',e.message.split('\n')[0]);process.exitCode=1;}};
ok('LB89 page 1 rule: 3 lines, Section 1 starts page 2, 7 pages like the PDF',()=>{const L=vm.runInContext('layout(A).map(p=>p.lines.length)',c);assert.equal(JSON.stringify(L),'[3,31,31,31,31,31,11]');});
ok('AM1024 is not a replacement amendment',()=>assert.equal(vm.runInContext('replacementInfo(B)',c),null));
