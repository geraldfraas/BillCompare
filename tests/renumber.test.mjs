// "Renumber the remaining subsections / paragraphs / sections ... accordingly": synthetic bill and amendments, no PDFs.
import assert from 'node:assert/strict';
import {ctx,plain,bill,amendment,text} from './synth.mjs';
let pass=0; const test=(n,f)=>{try{f();pass++;console.log('ok',n);}catch(e){process.exitCode=1;console.error('FAIL',n,e);}};

// page and line, as the layout engine numbers them, of the first line that contains `frag`
function at(m,frag){
  for(const pg of ctx.layout(m)) for(const L of pg.lines) if(L.segs.map(s=>s.text).join('').includes(frag)) return {p:pg.n,l:L.num};
  throw new Error('not found: '+frag);
}
const plan=(O,A)=>plain(ctx.planCompare(O,[A]));
const model=(O,A)=>{const pl=ctx.planCompare(O,[A]); return {pl,txt:text(pl.new)};};

const S1='Section 1. Section 77-2716, Reissue Revised Statutes of Nebraska, is amended to read:';
const SUB=['77-2716. (1) Each county shall file an annual report with the Department of Revenue by March 1.',
  '(2) The department shall publish every county report on its website within thirty days after receipt.',
  '(3) A county that fails to file the report required by this section shall forfeit its aid for that year.',
  '(4) The department shall adopt and promulgate rules and regulations to carry out this section.'];
const mk=()=>bill('LB7',[S1,...SUB]);

test('strike a subsection, then renumber the remaining subsections',()=>{
  const O=mk(), a=at(O,'(3) A county');
  const A=amendment('AM1','LB7',[`On page ${a.p}, line ${a.l}, strike beginning with “(3) A county” through “for that year.”`,'Renumber the remaining subsections accordingly.']);
  const {pl,txt}=model(O,A);
  assert.equal(pl.block,null);
  assert.ok(txt.some(t=>t.startsWith('(3) The department shall adopt')),'old (4) is now (3): '+JSON.stringify(txt));
  assert.ok(!txt.some(t=>t.startsWith('(4)')));
  assert.ok(!plain(pl).warns.some(w=>/Not applied/.test(w)),'nothing reported as not applied: '+JSON.stringify(pl.warns));
});
test('the first subsection after a statute number is counted as (1)',()=>{
  const O=mk(), a=at(O,'(2) The department');
  const A=amendment('AM1','LB7',[`On page ${a.p}, line ${a.l}, strike beginning with “(2) The department” through “after receipt.”`,'Renumber the remaining subsections accordingly.']);
  const {txt}=model(O,A);
  assert.ok(txt.some(t=>t.startsWith('77-2716. (1)'))); assert.ok(txt.some(t=>t.startsWith('(2) A county that fails'))); assert.ok(txt.some(t=>t.startsWith('(3) The department shall adopt')));
});
test('references to subsections in the text are flagged, not changed',()=>{
  const O=bill('LB7',[S1,...SUB.slice(0,3),'(4) Rules under subsection (3) of this section shall be adopted by the department.']), a=at(O,'(2) The department');
  const A=amendment('AM1','LB7',[`On page ${a.p}, line ${a.l}, strike beginning with “(2) The department” through “after receipt.”`,'Renumber the remaining subsections accordingly.']);
  const {pl,txt}=model(O,A);
  assert.ok(txt.some(t=>/^\(3\) Rules under subsection \(3\)/.test(t)),'the reference is left as printed: '+JSON.stringify(txt));
  assert.ok(pl.warns.some(w=>/References in the text to subsections/.test(w)));
});
test('lettered paragraphs are renumbered under their subsection',()=>{
  const O=bill('LB7',[S1,'77-2716. (1) A county shall file the report if it:','(a) Received state aid in the prior year;','(b) Employs more than ten people in the county;','(c) Owns real property in the county; or','(d) Has a population above five thousand people.','(2) The department shall publish the reports.']);
  const a=at(O,'(b) Employs');
  const A=amendment('AM1','LB7',[`On page ${a.p}, line ${a.l}, strike beginning with “(b) Employs” through “in the county;”`,'Renumber the remaining paragraphs accordingly.']);
  const {txt}=model(O,A);
  assert.ok(txt.some(t=>t.startsWith('(b) Owns real property')),JSON.stringify(txt)); assert.ok(txt.some(t=>t.startsWith('(c) Has a population')));
  assert.ok(txt.some(t=>t.startsWith('(2) The department')),'the subsection numbers are untouched');
});
test('markers that are not in order are refused and reported',()=>{
  const O=bill('LB7',[S1,'77-2716. (2) First.','(1) Second.','(3) Third paragraph of enough words to wrap the line a little.']), a=at(O,'(3) Third');
  const A=amendment('AM1','LB7',[`On page ${a.p}, line ${a.l}, strike “of enough words”`,'Renumber the remaining subsections accordingly.']);
  const {pl}=model(O,A);
  assert.ok(pl.warns.some(w=>/not in an order this tool can renumber/.test(w)),JSON.stringify(pl.warns));
});
test('renumbering with nothing changed before it is reported',()=>{
  const O=mk(); const A=amendment('AM1','LB7',['Strike section 1.','Renumber the remaining subsections accordingly.']);
  const pl=plan(O,A); assert.ok(pl.warns.some(w=>/no section was changed/.test(w)), JSON.stringify(pl));
});
test('subdivisions are reported as not handled',()=>{
  const O=mk(), a=at(O,'(3) A county');
  const A=amendment('AM1','LB7',[`On page ${a.p}, line ${a.l}, strike “for that year” and insert “in that year”`,'Renumber the remaining subdivisions accordingly.']);
  const {pl}=model(O,A); assert.ok(pl.warns.some(w=>/subdivisions/.test(w)),JSON.stringify(pl.warns));
});
test('"and correct the repealer" is accepted for sections and flagged',()=>{
  const O=bill('LB7',[S1,...SUB,'Sec. 2. The Revisor of Statutes shall assign numbers to the new sections of this act.','Sec. 3. Original section 77-2716, Reissue Revised Statutes of Nebraska, is repealed.']);
  const A=amendment('AM1','LB7',['Strike section 2.','Renumber the remaining sections and correct the repealer accordingly.']);
  const {pl,txt}=model(O,A);
  assert.ok(txt.some(t=>/^Sec\. 2\. Original section 77-2716/.test(t)),'Sec. 3 became Sec. 2: '+JSON.stringify(txt));
  assert.ok(pl.warns.some(w=>/repealer/.test(w)));
});
test('the older wording for sections still works, and references follow',()=>{
  const O=bill('LB7',[S1,...SUB,'Sec. 2. The Revisor of Statutes shall assign numbers to the new sections of this act.','Sec. 3. Sections 1 and 3 of this act become operative on January 1, 2028.']);
  const A=amendment('AM1','LB7',['Strike section 2.','Renumber the remaining sections and correct internal references accordingly.']);
  const {txt}=model(O,A); assert.ok(txt.some(t=>t.startsWith('Sec. 2. Sections 1 and 2 of this act become operative')),JSON.stringify(txt));
});
test('"Correct the operative date" is reported with the reason',()=>{
  const O=mk(), a=at(O,'(3) A county');
  const A=amendment('AM1','LB7',[`On page ${a.p}, line ${a.l}, strike “for that year” and insert “in that year”`,'Correct the operative date.']);
  const {pl}=model(O,A); assert.ok(pl.warns.some(w=>/\(it does not say what the date becomes\)/.test(w)),JSON.stringify(pl.warns));
});
console.log(pass+' renumber tests passed');
