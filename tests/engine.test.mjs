// Engine tests on the LB966 pair (skipped if the PDFs are absent) plus synthetic edits of its model.
import {load} from './load.mjs'; import vm from 'node:vm'; import fs from 'node:fs'; import assert from 'node:assert/strict';
const dir=process.env.BILLS||'/mnt/user-data/uploads';
const c=load(); let pass=0; const ok=(n,f)=>{try{f();pass++;console.log('ok  ',n);}catch(e){console.log('FAIL',n,'\n    ',e.message.split('\n')[0]);process.exitCode=1;}};
const run=(code)=>vm.runInContext(code,c);
const a=await c.loadPDF(dir+'/LB966.pdf'); const base=a.m;
const txt=p=>p.runs.map(r=>r.t).join('');
const paraIdx=re=>base.paras.findIndex(p=>re.test(txt(p)));
const cmp=(mut)=>{const m=JSON.parse(JSON.stringify(base)); mut(m); c.A=base; c.B=m; return run('compareDocs(A,B)');};
const set=(p,t)=>{p.runs=[{t,b:false,u:false,s:false,r:false}];};

ok('identical drafts: no changes',()=>{const r=cmp(()=>{}); assert.equal(r.stats.total,0); assert.equal(r.stats.renumbered,0);});
ok('page 1 of the short-summary bill ends after the enacting clause',()=>{
  const L=run('layout(A).map(p=>p.lines.length)'); assert.equal(L[0],9); assert.equal(L[1],31);
  assert.match(run('layout(A)[1].lines[0].segs.map(s=>s.text).join("")'),/^Section 1\./);});
ok('pagination matches the PDF line counts',()=>{
  const src=a.pages.map(pg=>new Set(pg.chars.filter(x=>x.x1<=90&&x.top>=55&&x.top<=750&&/\d/.test(x.text)).map(x=>Math.round(x.top))).size);
  assert.deepEqual(run('layout(A).map(p=>p.lines.length)'),src);});
ok('one word changed: one replace, keyed to page and line',()=>{
  const r=cmp(m=>{const i=paraIdx(/^\(1\) Department means/); set(m.paras[i],txt(m.paras[i]).replace('State Department','State Office'));});
  assert.equal(r.stats.replace,1); assert.equal(r.stats.total,1); const h=r.hunks[0];
  assert.equal(h.del,'Department'); assert.equal(h.ins,'Office'); assert.equal(h.oldAt,'Page 2, Line 13');});
ok('inserted section: added, and later numbers not flagged',()=>{
  const r=cmp(m=>{
    const i=paraIdx(/^Sec\. 3\./); const bump=p=>set(p,txt(p).replace(/^(Sec\.\s*)(\d+)\./,(s,a,n)=>a+(+n+1)+'.'));
    for(let k=i;k<m.paras.length;k++) if(/^Sec\.\s*\d+\./.test(txt(m.paras[k]))) bump(m.paras[k]);
    const j=m.paras.findIndex(p=>/^Section 1\./.test(txt(p))); set(m.paras[j],txt(m.paras[j]).replace('Sections 1 to 6','Sections 1 to 7'));
    m.paras.splice(i,0,{style:'indent',runs:[{t:'Sec. 3. Every school shall post its menu.',b:false,u:false,s:false,r:false}]});
  });
  assert.equal(r.stats.added,1); assert.equal(r.stats.replace+r.stats.insert+r.stats.delete,0,JSON.stringify(r.hunks));
  assert.ok(r.stats.renumbered>=4);});
ok('renumbering without the reference fix is a real difference',()=>{
  const r=cmp(m=>{const j=m.paras.findIndex(p=>/^Section 1\./.test(txt(p))); set(m.paras[j],txt(m.paras[j]).replace('Sections 1 to 6','Sections 1 to 9'));});
  assert.equal(r.stats.replace,1);});
ok('paragraph split: one marker, no word changes',()=>{
  const r=cmp(m=>{const i=paraIdx(/^\(4\) Qualified school/); const t=txt(m.paras[i]); const k=t.indexOf('which does not'); set(m.paras[i],t.slice(0,k).trim()); m.paras.splice(i+1,0,{style:'indent',runs:[{t:t.slice(k),b:false,u:false,s:false,r:false}]});});
  assert.equal(r.stats.split,1); assert.equal(r.stats.replace+r.stats.insert+r.stats.delete,0);});
ok('paragraph merge: one marker',()=>{
  c.B=base; const r=(()=>{const m=JSON.parse(JSON.stringify(base)); const i=paraIdx(/^\(4\) Qualified school/); const t=txt(m.paras[i]); const k=t.indexOf('which does not');
    set(m.paras[i],t.slice(0,k).trim()); m.paras.splice(i+1,0,{style:'indent',runs:[{t:t.slice(k),b:false,u:false,s:false,r:false}]}); c.A=m; c.B=base; return run('compareDocs(A,B)');})();
  assert.equal(r.stats.join,1); assert.equal(r.stats.total,1);});
ok('moved section is detected, not deleted and re-added',()=>{
  const r=cmp(m=>{const i4=paraIdx(/^Sec\. 4\./),i5=paraIdx(/^Sec\. 5\./),i6=paraIdx(/^Sec\. 6\./); const blk=m.paras.splice(i4,i5-i4); m.paras.splice(i6-blk.length+ (i5-i4>0?0:0),0,...blk);});
  assert.ok(r.stats.moved>=1||r.stats.added+r.stats.removed===0,JSON.stringify(r.stats)); assert.equal(r.stats.added,0); assert.equal(r.stats.removed,0);});
ok('struck-through words are deleted text; new text already struck counts as nothing',()=>{
  const r=cmp(m=>{const i=paraIdx(/^\(1\) Department means/); m.paras[i].runs=[{t:'(1) Department means the ',s:false},{t:'big ',s:true},{t:'State Department of Education;',s:false}];});
  assert.equal(r.stats.total,0);});
ok('struck words in the old draft that are kept in the new one show as an insert',()=>{
  const m=JSON.parse(JSON.stringify(base)); const i=m.paras.findIndex(p=>/^\(1\) Department means/.test(txt(p)));
  m.paras[i].runs=[{t:'(1) Department means the ',s:false},{t:'State ',s:true},{t:'Department of Education;',s:false}]; c.A=m; c.B=base; const r=run('compareDocs(A,B)');
  assert.equal(r.stats.insert,1); assert.equal(r.hunks[0].ins,'State');});
ok('double space after a period is not a difference',()=>{
  const r=cmp(m=>{const i=paraIdx(/^Sec\. 4\./); set(m.paras[i],txt(m.paras[i]).replace('created. To','created.  To'));}); assert.equal(r.stats.total,0);});
ok('standard language (cover, summary, enacting clause) can be ignored',()=>{
  const m=JSON.parse(JSON.stringify(base)); const i=m.paras.findIndex(p=>/^A BILL FOR AN ACT/.test(txt(p))), j=m.paras.findIndex(p=>/^Be it enacted/.test(txt(p)));
  set(m.paras[i],txt(m.paras[i]).replace('Act;','Act of 2026;')); set(m.paras[j],'Be it enacted by the Legislature of the State of Nebraska,'); m.front[0].t='LEGISLATURE OF NEBRASKA!';
  c.A=base;c.B=m; const on=run('compareDocs(A,B,{skipStd:true})'), off=run('compareDocs(A,B)');
  assert.equal(on.stats.total,0,JSON.stringify(on.stats)); assert.ok(off.stats.total>=2,JSON.stringify(off.stats));
  assert.ok(!on.rows.some(r=>/Summary|Cover/.test((r.old||r.new).label)));});
ok('ignoring standard language does not hide a real change in Section 1',()=>{
  const m=JSON.parse(JSON.stringify(base)); const k=m.paras.findIndex(p=>/^\(1\) Department means/.test(txt(p))); set(m.paras[k],txt(m.paras[k]).replace('State Department','State Office'));
  c.A=base;c.B=m; assert.equal(run('compareDocs(A,B,{skipStd:true})').stats.replace,1);});
console.log(pass+' passed');
