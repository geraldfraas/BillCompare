// Moved passages: a passage deleted in one place and inserted word for word in another is one move.
import assert from 'node:assert/strict';
import {ctx,plain,bill} from './synth.mjs';
let pass=0; const test=(n,f)=>{try{f();pass++;console.log('ok',n);}catch(e){process.exitCode=1;console.error('FAIL',n,e);}};
const cmp=(a,b)=>plain(ctx.compareDocs(a,b,{skipStd:true}));
const kinds=r=>r.hunks.map(h=>h.kind).sort().join(',');

const P1='Section 1. (1) Each county shall file an annual report with the Department of Revenue by March 1.';
const P2='(2) The department shall publish every county report on its website within thirty days after receipt.';
const P3='(3) A county that fails to file the report required by this section shall forfeit its aid for that year.';

test('a long paragraph moved inside a section is one move',()=>{
  const r=cmp(bill('LB1',[P1,P2,P3]),bill('LB1',[P1,P3,P2]));
  assert.equal(r.stats.pmoved,1); assert.equal(r.stats.insert,0); assert.equal(r.stats.delete,0); assert.equal(r.stats.total,1);
  assert.equal(kinds(r),'movein,moveout');
  const mi=r.hunks.find(h=>h.kind==='movein'), mo=r.hunks.find(h=>h.kind==='moveout');
  assert.equal(mi.pair,mo.id); assert.equal(mo.pair,mi.id);
  assert.ok(mi.oldAt&&mo.oldAt, 'both ends carry a location');
});
test('the words of a move are marked as moved, not as deleted or inserted',()=>{
  const A=bill('LB1',[P1,P2,P3]), B=bill('LB1',[P1,P3,P2]);
  const r=ctx.compareDocs(A,B,{skipStd:true});
  const toks=[...r.rows.flatMap(x=>[x.old,x.new].filter(Boolean).flatMap(s=>s.toks))];
  assert.ok(toks.some(t=>t.st==='mov'));
  assert.ok(!toks.some(t=>t.st==='del'||t.st==='ins'), 'no leftover del/ins marks');
});
test('a move is reported at the line where the passage starts, and its mark does not begin on a stray period',()=>{
  const A=bill('LB1',[P1,P2,P3]), B=bill('LB1',[P1,P3,P2]);
  const lineOf=(m,frag)=>{for(const pg of ctx.layout(m))for(const L of pg.lines)if(L.segs.map(s=>s.text).join('').includes(frag))return `Page ${pg.n}, Line ${L.num}`;};
  const R=ctx.compareDocs(A,B,{skipStd:true}), r=plain(R);
  const mi=r.hunks.find(h=>h.kind==='movein'), mo=r.hunks.find(h=>h.kind==='moveout');
  assert.equal(mi.newAt,lineOf(B,'(2) The department'),'new location'); assert.equal(mo.oldAt,lineOf(A,'(2) The department'),'old location');
  assert.ok(!mi.ins.startsWith('.')&&mi.ins.endsWith('receipt.'),'moved text is the passage itself: '+mi.ins);
  const newToks=R.rows.flatMap(x=>x.new?x.new.toks:[]).filter(t=>t.st==='mov'&&!t.brk);
  assert.equal(newToks[0].t,'(2)'); assert.equal(newToks[newToks.length-1].t,'.');
});
test('a short passage moved stays a delete and an insert',()=>{
  const S='(3) Report by March 1.';
  const r=cmp(bill('LB1',[P1,P2,S]),bill('LB1',[P1,S,P2]));
  assert.equal(r.stats.pmoved,0); assert.ok(r.stats.insert+r.stats.delete>=1);
});
test('a moved passage that was also edited is not paired',()=>{
  const r=cmp(bill('LB1',[P1,P2,P3]),bill('LB1',[P1,P3.replace('forfeit','lose'),P2.replace('thirty','sixty')]));
  assert.equal(r.stats.pmoved,0);
});
test('a passage moved to another section is a move, listed with both sections',()=>{
  const fill=(w,n)=>Array.from({length:n},(_,i)=>`(${i+4}) The ${w} board shall review application number ${i+1} and notify each ${w} applicant, in writing, of the decision reached.`);
  const A=[P1,P2,...fill('alpha',6),P3,'Sec. 2. The Revisor of Statutes shall assign numbers to the new sections of this act.',...fill('omega',6).map(x=>x.replace(/^\(\d+\) /,''))];
  const B=[P1,P2,...fill('alpha',6),'Sec. 2. The Revisor of Statutes shall assign numbers to the new sections of this act.',...fill('omega',6).map(x=>x.replace(/^\(\d+\) /,'')),P3];
  const r=cmp(bill('LB1',A),bill('LB1',B));
  assert.equal(r.stats.pmoved,1);
  const mi=r.hunks.find(h=>h.kind==='movein'), mo=r.hunks.find(h=>h.kind==='moveout');
  assert.ok(mi&&mo&&mi.pair===mo.id&&mi.row!==mo.row,'ends are in different sections');
});
test('two identical long passages deleted and inserted pair one to one',()=>{
  const r=cmp(bill('LB1',[P1,P2,P3,'Sec. 2. Other text here that stays the same in both drafts of the bill.',P2]),bill('LB1',[P1,P3,'Sec. 2. Other text here that stays the same in both drafts of the bill.',P2,P2]));
  assert.ok(r.hunks.every(h=>h.pair==null||r.hunks[h.pair].pair===h.id));
});
test('identical drafts report no moves',()=>{
  const r=cmp(bill('LB1',[P1,P2,P3]),bill('LB1',[P1,P2,P3]));
  assert.equal(r.stats.total,0); assert.equal(r.stats.pmoved,0);
});
console.log(pass+' move tests passed');
