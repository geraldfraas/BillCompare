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
