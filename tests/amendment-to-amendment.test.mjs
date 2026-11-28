// AM1024 ("1. Strike section 1.") amends AM701 to LB89. Needs AM701.pdf and AM1024.pdf in $BILLS2 (default /tmp).
import {load} from './load.mjs'; import vm from 'node:vm'; import fs from 'node:fs'; import assert from 'node:assert/strict';
const d=process.env.BILLS2||'/tmp';
if(!fs.existsSync(d+'/AM701.pdf')||!fs.existsSync(d+'/AM1024.pdf')){console.log('skipped: AM701.pdf / AM1024.pdf not found in '+d);process.exit(0);}
const c=load(); const p=await c.loadPDF(d+'/AM701.pdf'), ch=await c.loadPDF(d+'/AM1024.pdf'); c.P=p.m; c.C=ch.m;
const ok=(n,f)=>{try{f();console.log('ok  ',n);}catch(e){console.log('FAIL',n,'\n    ',e.message.split('\n')[0]);process.exitCode=1;}};
ok('AM701 pagination matches its PDF (27 lines on page 1, 8 pages)',()=>assert.equal(vm.runInContext('JSON.stringify(layout(P).map(p=>p.lines.length))',c),'[27,31,31,31,31,31,31,21]'));
ok('AM1024 is recognised as an amendment to AM701',()=>assert.ok(vm.runInContext('childOf(C,P)',c)));
ok('striking section 1 removes exactly that section',()=>{
  const r=vm.runInContext('(()=>{const a=amendedModel(P,C),x=compareDocs(P,a.model);return {a:a.applied,u:a.unsupported,m:a.missing,rows:x.rows.map(r=>[r.kind,(r.old||r.new).label]),stats:x.stats};})()',c);
  assert.equal(r.u.length,0); assert.equal(r.m.length,0); assert.equal(r.stats.removed,1); assert.equal(r.stats.total,1);
  assert.equal(JSON.stringify(r.rows.find(x=>x[0]==='removed')),'["removed","Section 1."]');});
ok('the parent is not changed',()=>assert.equal(vm.runInContext('(()=>{const n=P.paras.length;amendedModel(P,C);return P.paras.length===n;})()',c),true));
