// Bill vs a replacement amendment (AM2477 to LB1212). Needs the two PDFs in $BILLS2 (default /tmp); skipped if absent.
import {load} from './load.mjs'; import vm from 'node:vm'; import fs from 'node:fs'; import assert from 'node:assert/strict';
const d=process.env.BILLS2||'/tmp';
if(!fs.existsSync(d+'/AM2477.pdf')||!fs.existsSync(d+'/LB1212.pdf')){console.log('skipped: AM2477.pdf / LB1212.pdf not found in '+d);process.exit(0);}
const c=load(); const am=await c.loadPDF(d+'/AM2477.pdf'), bill=await c.loadPDF(d+'/LB1212.pdf'); c.A=bill.m; c.B=am.m;
const ok=(n,f)=>{try{f();console.log('ok  ',n);}catch(e){console.log('FAIL',n,'\n    ',e.message.split('\n')[0]);process.exitCode=1;}};
const r=vm.runInContext('compareDocs(A,B)',c);
ok('amendment pagination matches its PDF (27 lines on page 1, 7 pages)',()=>{const L=vm.runInContext('layout(B).map(p=>p.lines.length)',c);assert.equal(L.length,7);assert.equal(L[0],27);});
ok('bill pagination matches its PDF (short page 1, 6 pages)',()=>{const L=vm.runInContext('layout(A).map(p=>p.lines.length)',c);assert.equal(L.length,6);assert.equal(L[0],6);});
ok('replacement mode detected, with a note',()=>{assert.ok(r.replace);assert.match(r.notes[0],/AM2477 replaces the text of LB1212/);});
ok('instruction line, cover and summary are not compared',()=>{assert.ok(!r.rows.some(x=>/Summary|Cover|Amendment text/.test((x.old||x.new).label)));});
ok('"sections 3 to 8" vs "3 to 9" follows the renumbering: Section 1 unchanged',()=>{assert.equal(r.rows[0].changed,false);});
ok('swapped slots still detect the amendment',()=>{c.A=am.m;c.B=bill.m;assert.ok(vm.runInContext('compareDocs(A,B)',c).replace);});
