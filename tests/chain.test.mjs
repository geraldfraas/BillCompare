// The LB933 chain: LB933 <- AM2192 (replaces) <- AM2602 (replaces) <- AM2855 (page/line insert) <- FA1187 (floor, adds inserts to AM2855).
// Needs LB933, AM2192, AM2602, AM2855, FA1187 .pdf in $BILLS2 (default /tmp).
import {load} from './load.mjs'; import vm from 'node:vm'; import fs from 'node:fs'; import assert from 'node:assert/strict';
const d=process.env.BILLS2||'/tmp', names=['LB933','AM2192','AM2602','AM2855','FA1187'];
if(!names.every(f=>fs.existsSync(d+'/'+f+'.pdf'))){console.log('skipped: LB933 chain PDFs not found in '+d);process.exit(0);}
const c=load(); const M={}; for(const f of names) M[f]=(await c.loadPDF(d+'/'+f+'.pdf')).m; c.M=M;
const ok=(n,f)=>{try{f();console.log('ok  ',n);}catch(e){console.log('FAIL',n,'\n    ',e.message.split('\n')[0]);process.exitCode=1;}};
const run=x=>vm.runInContext(x,c);
const cmp=(o,ns)=>JSON.parse(run(`(()=>{const p=planCompare(M.${o},[${ns.map(n=>'M.'+n).join(',')}]);if(p.block)return JSON.stringify({block:p.block});const x=compareDocs(p.old,p.new);return JSON.stringify({s:x.stats,w:p.warns,n:[...p.notes,...x.notes],h:x.hunks.map(h=>[h.kind,h.del,h.ins,h.oldAt,h.newAt]),mode:p.mode});})()`));
ok('floor amendment is read as plain text, with its target',()=>assert.equal(run('(()=>{const i=amendInfo(M.FA1187);return i.kind+" "+i.target+" "+i.ops.length+" "+i.unsupported.length;})()'),'floor AM2855 2 0'));
ok('AM2855 is read as one instruction aimed at AM2602',()=>assert.equal(run('(()=>{const i=amendInfo(M.AM2855);return i.kind+" "+i.target+" "+i.ops.length;})()'),'instr AM2602 1'));
ok('LB933 vs AM2192: replacement, Section 2 changes',()=>{const r=cmp('LB933',['AM2192']); assert.equal(r.mode,'drafts'); assert.ok(r.s.total>0); assert.ok(r.n[0].includes('AM2192 replaces the text of LB933'));});
ok('AM2602 + AM2855: one insert, at page 1 line 14 of AM2602',()=>{const r=cmp('AM2602',['AM2855']); assert.equal(r.s.total,1); assert.equal(r.h[0][0],'insert'); assert.match(r.h[0][2],/^and based upon a preponderance of the current scientific evidence/);});
ok('AM2602 + AM2855 + FA1187: three inserts, nothing left unapplied',()=>{const r=cmp('AM2602',['AM2855','FA1187']); assert.equal(r.s.insert,3); assert.equal(r.s.total,3); assert.equal(r.w.length,0);});
ok('FA1187 alone is refused: it amends AM2855, which is not loaded',()=>assert.match(cmp('AM2602',['FA1187']).block,/amends AM2855/));
ok('whole chain from the bill, files in any order',()=>{const r=cmp('LB933',['FA1187','AM2855','AM2602','AM2192']); assert.ok(!r.block); assert.equal(r.w.length,0); assert.match(r.n.join(' '),/AM2192 \(replaces the text\); AM2602 \(replaces the text\); AM2855 \+ FA1187 \(3 instructions\)/);});
ok('the same final text whether AM2602 is loaded last or first',()=>{const a=cmp('LB933',['AM2192','AM2602','AM2855','FA1187']), b=cmp('LB933',['FA1187','AM2602','AM2855','AM2192']); assert.equal(JSON.stringify(a.s),JSON.stringify(b.s));});
ok('AM2602 vs AM2192 (replacement amending replacement) compares as drafts',()=>{const r=cmp('AM2192',['AM2602']); assert.equal(r.mode,'drafts'); assert.ok(r.s.total>0); assert.match(r.n[0],/AM2602 replaces the text of AM2192/);});

// --- Renumber the remaining sections accordingly (synthetic amendment on LB966; needs LB966.pdf in $BILLS, default /mnt/user-data/uploads)
const bd=process.env.BILLS||'/mnt/user-data/uploads';
if(fs.existsSync(bd+'/LB966.pdf')){
  c.M.LB966=(await c.loadPDF(bd+'/LB966.pdf')).m;
  const am=txts=>({docType:'amendment',running:['AM9999','LB966'],front:[],paras:txts.map(t=>({style:'indent',runs:[{t,b:false,u:false,s:false,r:false}]})),layout:{}});
  c.AMS=am(['1. Strike section 3.','2. Renumber the remaining sections accordingly.']); c.AMN=am(['1. Strike section 3.']);
  ok('Strike section 3 + Renumber: later sections and references follow, no false changes',()=>{
    const r=JSON.parse(run('(()=>{const p=planCompare(M.LB966,[AMS]);if(p.block)return JSON.stringify({b:p.block});const x=compareDocs(p.old,p.new);return JSON.stringify({s:x.stats,w:p.warns,t:p.new.paras.map(q=>q.runs.map(z=>z.t).join(""))});})()'));
    assert.ok(!r.b,r.b); assert.equal(r.s.removed,1); assert.equal(r.s.replace+r.s.insert+r.s.delete,0,JSON.stringify(r.s)); assert.ok(r.s.renumbered>=2); assert.equal(r.w.length,0);
    const heads=r.t.map(s=>s.match(/^(?:Section|Sec\.)\s*(\d+)\./)).filter(Boolean).map(m=>+m[1]);
    assert.equal(heads.join(','),heads.map((_,k)=>k+1).join(','));
    assert.match(r.t.find(s=>/^Section 1\./.test(s)),/Sections 1 to 5 of this act/);});
  ok('Strike section 3 without Renumber leaves the numbers alone',()=>{
    const r=JSON.parse(run('(()=>{const p=planCompare(M.LB966,[AMN]);const x=compareDocs(p.old,p.new);return JSON.stringify(x.stats);})()')); assert.equal(r.renumbered,0); assert.equal(r.removed,1);});
}
