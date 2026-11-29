// Matcher/reference regression tests need no PDFs or dependencies.
// BILLS650=/path/to/both/PDFs node tests/provisions.test.mjs runs the real-reader integration.
import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const c=vm.createContext({console});
vm.runInContext(fs.readFileSync(path.join(root,'src/compare.js'),'utf8'),c);
const run=s=>vm.runInContext(s,c),plain=x=>JSON.parse(JSON.stringify(x));let pass=0;
function test(name,f){try{f();pass++;console.log('ok',name);}catch(e){process.exitCode=1;console.error('FAIL',name,e);}}
run(`
function section(num,text){
 const raw=text.split(/\\s+/).map(w=>({cells:[...w].map(c=>({c})),line:0,end:0}));
 const toks=splitPunct(raw);return {num,kind:'sec',toks,eff:toks.map((_,i)=>i)};
}
function statute(num,id,body='The taxpayer shall keep accurate records.'){
 return section(num,'Section '+id+', Revised Statutes Cumulative Supplement, 2024, is amended to read: '+id+' '+body);
}
function ref(text,entries){const s=section(99,text);applyRefMap(s,new Map(entries));return s.eff.map(i=>s.toks[i]).map(t=>(t.sp?' ':'')+t.cmp).join('').trim();}
`);
// splitPunct tokens normally receive cmp in docSections; mirror that initialization here.
run(`const rawSection=section;section=function(num,text){const s=rawSection(num,text);for(const t of s.toks)t.cmp=t.t;return s;};`);
test('unique statute identity survives a complete rewrite',()=>assert.equal(run(`matchSections([statute(9,'77-2716','Income tax.')],[statute(40,'77-2716','A new exemption applies.')]).po[0]`),0));
test('different statutes cannot pair even at the same bill number',()=>assert.equal(run(`matchSections([statute(9,'77-2716')],[statute(9,'77-2711')]).po[0]`),-1));
test('no forced positional leftover pairing',()=>assert.equal(run(`matchSections([section(1,'Dogs must be licensed.')],[section(1,'Railroads receive fuel grants.')]).pairs.length`),0));
test('amended statute cannot pair with uncodified text',()=>assert.equal(run(`matchSections([statute(1,'13-3106')],[section(5,'The taxpayer shall keep accurate records.')]).pairs.length`),0));
test('statute commas and decimals preserved',()=>assert.equal(run(`provisionInfo(statute(1,'77-27,187.02')).statute`),'77-27,187.02'));
test('body citation does not establish identity',()=>assert.equal(run(`provisionInfo(section(1,'A taxpayer under section 77-908 may apply.')).statute`),null));
test('duplicate statute identity resolved by distinct exact text',()=>assert.deepEqual(plain(run(`Array.from(matchSections([statute(1,'77-908','Alpha.'),statute(2,'77-908','Beta.')],[statute(7,'77-908','Beta.'),statute(8,'77-908','Alpha.')]).po)`)),[1,0]));
test('identical duplicate copies do not establish reference identity',()=>assert.equal(run(`(()=>{const O=[section(1,'Identical.'),section(2,'Identical.')],N=[section(3,'Identical.'),section(4,'Identical.')];return reliableRefMap(O,N,matchSections(O,N)).size;})()`),0));
test('insertions alone do not establish moves',()=>assert.equal(run(`matchSections([section(1,'Apples.'),section(2,'Pears.')],[section(1,'Bananas.'),section(2,'Apples.'),section(3,'Pears.')]).pairs.filter(p=>p.kind==='moved').length`),0));
test('reordering detected after provision identity',()=>assert.equal(run(`matchSections([statute(1,'77-908'),statute(2,'77-2703')],[statute(8,'77-2703'),statute(9,'77-908')]).pairs.filter(p=>p.kind==='moved').length`),1));
test('operative dates pair by document role',()=>assert.equal(run(`matchSections([section(33,'Sections 1 to 4 of this act become operative on January 1, 2026.')],[section(59,'This act becomes operative on July 1, 2027.')]).pairs[0].reason`),'document-role'));
test('ordinary and outright repeals remain distinct',()=>assert.equal(run(`matchSections([section(1,'Original section 77-908, Reissue Revised Statutes of Nebraska, is repealed.')],[section(2,'The following section is outright repealed: Section 77-908.')]).pairs.length`),0));
test('complete reference list maps atomically',()=>assert.equal(run(`ref('Sections 1, 2, and 3 of this act.',[[1,5],[2,6],[3,7]])`),'Sections 5, 6, and 7 of this act.'));
test('partially unknown list stays wholly literal',()=>assert.equal(run(`ref('Sections 1 and 2 of this act.',[[1,5]])`),'Sections 1 and 2 of this act.'));
test('fully consecutive range maps',()=>assert.equal(run(`ref('Sections 1 to 3 of this act.',[[1,5],[2,6],[3,7]])`),'Sections 5 to 7 of this act.'));
test('unmapped interior of range stays literal',()=>assert.equal(run(`ref('Sections 1 to 3 of this act.',[[1,5],[3,7]])`),'Sections 1 to 3 of this act.'));
test('new interior provision cannot disappear through endpoint mapping',()=>assert.equal(run(`ref('Sections 1 to 3 of this act.',[[1,5],[2,7],[3,8]])`),'Sections 1 to 3 of this act.'));
test('external reference stays literal',()=>assert.equal(run(`ref('Section 77-908 applies.',[[77,100]])`),'Section 77-908 applies.'));
test('unreliable pairs excluded from reference map',()=>assert.equal(run(`reliableRefMap([section(1,'Alpha.')],[section(2,'Beta.')],{pairs:[{i:0,j:0,reliable:false}]}).size`),0));
console.log(pass+' focused tests passed');
if(process.env.BILLS650){
 const {load}=await import('./load.mjs');const full=load();
 full.old=(await full.loadPDF(path.join(process.env.BILLS650,'LB650-intro.pdf'))).m;
 full.newer=(await full.loadPDF(path.join(process.env.BILLS650,'LB650.pdf'))).m;
 const r=plain(vm.runInContext('compareDocs(old,newer,{skipStd:true})',full)),rows=r.rows.filter(r=>r.kind!=='stub');
 const expected=[[2,13],[4,36],[5,37],[7,39],[8,41],[12,42],[13,43],[14,44],[15,45],[17,46],[19,47],[21,48],[22,49],[25,50],[26,51],[28,53],[31,54],[32,55]];
 test('LB650 all 18 shared statutes paired correctly',()=>assert.deepEqual(rows.filter(r=>r.old&&r.new&&r.old.provision.type==='statute').map(r=>[r.old.num,r.new.num]),expected));
 test('LB650 every original section accounted for',()=>assert.deepEqual(rows.filter(r=>r.old).map(r=>r.old.num).sort((a,b)=>a-b),Array.from({length:37},(_,i)=>i+1)));
 test('LB650 every revised section accounted for',()=>assert.deepEqual(rows.filter(r=>r.new).map(r=>r.new.num).sort((a,b)=>a-b),Array.from({length:63},(_,i)=>i+1)));
 test('LB650 false pairings rejected',()=>{for(const [a,b]of [[1,5],[6,38],[9,40],[10,41],[27,52],[36,62]])assert.ok(!rows.some(r=>r.old?.num===a&&r.new?.num===b));});
 test('LB650 closing provisions compared conservatively',()=>{assert.ok(rows.some(r=>r.old?.num===33&&r.new?.num===59&&r.hunks.length));assert.ok(rows.some(r=>r.old?.num===37&&r.new?.num===63&&!r.hunks.length));});
}else console.log('SKIP real-reader LB650 integration: set BILLS650');
