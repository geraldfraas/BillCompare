// AM1024 ("1. Strike section 1.") amends AM701 to LB89. Needs AM701.pdf, AM1024.pdf, LB89.pdf in $BILLS2 (default /tmp).
import {load} from './load.mjs'; import vm from 'node:vm'; import fs from 'node:fs'; import assert from 'node:assert/strict';
const d=process.env.BILLS2||'/tmp';
if(!['AM701','AM1024','LB89'].every(f=>fs.existsSync(d+'/'+f+'.pdf'))){console.log('skipped: AM701.pdf / AM1024.pdf / LB89.pdf not found in '+d);process.exit(0);}
const c=load(); const M={}; for(const f of ['AM701','AM1024','LB89']) M[f]=(await c.loadPDF(d+'/'+f+'.pdf')).m; c.M=M;
const ok=(n,f)=>{try{f();console.log('ok  ',n);}catch(e){console.log('FAIL',n,'\n    ',e.message.split('\n')[0]);process.exitCode=1;}};
const run=x=>vm.runInContext(x,c);
ok('AM701 pagination matches its PDF (27 lines on page 1, 8 pages)',()=>assert.equal(run('JSON.stringify(layout(M.AM701).map(p=>p.lines.length))'),'[27,31,31,31,31,31,31,21]'));
ok('AM1024 is read as an instruction amendment to AM701',()=>assert.equal(run('(()=>{const i=amendInfo(M.AM1024);return i.kind+" "+i.target+" "+i.ops.length;})()'),'instr AM701 1'));
ok('AM701 + AM1024: exactly Section 1 removed',()=>{
  const r=JSON.parse(run('(()=>{const p=planCompare(M.AM701,[M.AM1024]);const x=compareDocs(p.old,p.new);return JSON.stringify({b:p.block,s:x.stats,rows:x.rows.filter(r=>r.kind==="removed").map(r=>r.old.label)});})()'));
  assert.equal(r.b,null); assert.equal(r.s.removed,1); assert.equal(r.s.total,1); assert.equal(r.rows[0],'Section 1.');});
ok('LB89 + AM1024 alone is refused (AM1024 amends AM701, which is not in the chain)',()=>assert.match(run('planCompare(M.LB89,[M.AM1024]).block||""'),/amends AM701/));
ok('LB89 + AM701 + AM1024 (any order) compares',()=>assert.equal(run('planCompare(M.LB89,[M.AM1024,M.AM701]).block'),null));
ok('the parent is not changed',()=>assert.equal(run('(()=>{const n=M.AM701.paras.length;planCompare(M.AM701,[M.AM1024]);return M.AM701.paras.length===n;})()'),true));
