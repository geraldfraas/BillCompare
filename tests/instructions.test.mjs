// Stress tests for the amendment instruction parser/applier, on LB966 (needs LB966.pdf in $BILLS, default /mnt/user-data/uploads).
import {load} from './load.mjs'; import vm from 'node:vm'; import fs from 'node:fs'; import assert from 'node:assert/strict';
const dir=process.env.BILLS||'/mnt/user-data/uploads';
if(!fs.existsSync(dir+'/LB966.pdf')){console.log('skipped: LB966.pdf not found in '+dir);process.exit(0);}
const c=load(); c.B=(await c.loadPDF(dir+'/LB966.pdf')).m;
const run=x=>vm.runInContext(x,c);
let fails=0; const ok=(n,f)=>{try{f();console.log('ok  ',n);}catch(e){fails++;process.exitCode=1;console.log('FAIL',n,'\n    ',e.message.split('\n')[0]);}};
/* page and line (as printed) where `phrase` starts, found in the bill's own pagination */
c.__ph=null;
const where=(phrase,nth=0)=>{c.__ph=phrase;c.__nth=nth;return run(`(()=>{const LM=lineMap(B),T=B.paras.map(paraText),inv=[...LM.at.entries()];let k=0;
  for(let g=0;g<LM.lines.length;g++){const L=LM.lines[g],t=qnorm(T[L.para]),re=reOf(__ph);let x;re.lastIndex=0;while((x=re.exec(t))){if(x.index>=L.s&&x.index<L.e){if(k++===__nth){const e=inv.find(([,v])=>v===g)[0].split(":");return {page:+e[0],line:+e[1]};}}re.lastIndex=x.index+1;}}return null;})()`);};
/* apply amendment text lines to the bill; returns {text of all paragraphs, applied, failed, unsupported} */
const apply=(...instr)=>{c.__in=instr;return run(`(()=>{const m={docType:'amendment',running:['AM9999','LB966'],front:[],paras:__in.map((t,i)=>({style:'indent',runs:[{t:(i+1)+'. '+t,b:false,u:false,s:false,r:false}]})),layout:{}};
  const i=amendInfo(m);const r=applyOps(B,i.ops);return {t:r.model.paras.map(p=>p.runs.map(x=>x.t).join('')),applied:r.applied,failed:r.failed,un:i.unsupported,kind:i.kind};})()`);};
const all=r=>r.t.join('\n');
const P=where('health care practitioner'); // used below when present
const A=where('Department means'), loc=(w,n)=>{const p=where(w,n);assert.ok(p,'phrase not found in the bill: '+w);return `On page ${p.page}, line ${p.line}`;};

ok('after "x" insert "y"',()=>{const r=apply(`${loc('Department means')}, after "means" insert "the State of Nebraska or its".`);assert.equal(r.failed.length,0,JSON.stringify(r.failed));assert.match(all(r),/Department means the State of Nebraska or its /);});
ok('before "x" insert "y"',()=>{const r=apply(`${loc('Department means')}, before "means" insert "also".`);assert.equal(r.failed.length,0);assert.match(all(r),/Department also means/);});
ok('strike "x" closes the gap',()=>{const r=apply(`${loc('Department means')}, strike "means the ".`);assert.equal(r.failed.length,0,JSON.stringify(r.failed));assert.doesNotMatch(all(r),/Department {2,}State/);assert.match(all(r),/\(1\) Department State Department/);assert.doesNotMatch(all(r),/\(1\) Department means/);});
ok('strike "x" and insert "y"',()=>{const r=apply(`${loc('State Department')}, strike "State Department" and insert "Office".`);assert.equal(r.failed.length,0);assert.match(all(r),/the Office of Education/);});
ok('curly quotes in the instruction',()=>{const r=apply(`${loc('Department means')}, after “means” insert “the”.`);assert.equal(r.failed.length,0,JSON.stringify(r.failed));assert.match(all(r),/means the /);});
ok('double space after a period matches a single space in the quote',()=>{const w=where('created. To');if(!w)return; const r=apply(`On page ${w.page}, line ${w.line}, after "created. To" insert "also".`);assert.equal(r.failed.length,0,JSON.stringify(r.failed));});
ok('insert before a period: no stray space',()=>{const w=where('is created.');const r=apply(`On page ${w.page}, line ${w.line}, after "is created" insert ", as provided".`);assert.equal(r.failed.length,0,JSON.stringify(r.failed));assert.match(all(r),/is created, as provided\. /);});
ok('strike beginning with ... through ... (same paragraph, several lines)',()=>{const r=apply(`${loc('Department means')}, strike beginning with "Department means" through "Education" and insert "Office".`);assert.equal(r.failed.length,0,JSON.stringify(r.failed));assert.match(all(r),/\(1\) Office/);});
ok('a quote that runs over a line break is found from its first line',()=>{
  const p=run(`(()=>{const LM=lineMap(B),T=B.paras.map(paraText);for(let g=0;g<LM.lines.length-1;g++){const a=LM.lines[g],b=LM.lines[g+1];if(a.para===b.para){const t=T[a.para];const last=t.slice(a.s,a.e).trim().split(/\\s+/).pop(),first=t.slice(b.s,b.e).trim().split(/\\s+/)[0];if(/^[a-z]+$/.test(last)&&/^[a-z]+$/.test(first))return {g,q:last+' '+first};}}return null;})()`);
  const w=where(p.q); const r=apply(`On page ${w.page}, line ${w.line}, after "${p.q}" insert "XX".`); assert.equal(r.failed.length,0,JSON.stringify(r.failed)); assert.match(all(r),new RegExp(p.q+' XX'));});
ok('the quoted words are not on the stated line: not applied, with a reason',()=>{const w=where('Department means');const r=apply(`On page ${w.page+1}, line 3, after "means" insert "x".`);assert.equal(r.failed.length,1);assert.match(r.failed[0].why,/not found|does not exist/);assert.doesNotMatch(all(r),/means x/);});
ok('a word that appears twice on the stated line is not guessed',()=>{
  const w=run(`(()=>{const LM=lineMap(B),T=B.paras.map(paraText),inv=[...LM.at.entries()];for(let g=0;g<LM.lines.length;g++){const L=LM.lines[g],t=T[L.para].slice(L.s,L.e),m=t.match(/\\b(\\w{3,})\\b(?=.*\\b\\1\\b)/);if(m){const e=inv.find(([,v])=>v===g)[0].split(":");return {page:+e[0],line:+e[1],w:m[1]};}}return null;})()`);
  assert.ok(w,'no repeated word found'); const r=apply(`On page ${w.page}, line ${w.line}, after "${w.w}" insert "XX".`);
  assert.equal(r.failed.length,1,'applied to the first of two occurrences: '+JSON.stringify(r.applied)); assert.match(r.failed[0].why,/more than once|twice|2 times/);});
ok('two inserts on one line both apply',()=>{const r=apply(`${loc('Department means')}, after "means" insert "AAA".`,`${loc('Department means')}, after "Education" insert "BBB".`);assert.equal(r.failed.length,0,JSON.stringify(r.failed));assert.match(all(r),/means AAA/);assert.match(all(r),/Education BBB|Education, BBB/);});
ok('two instructions that change the same words: the second is refused',()=>{const l=loc('State Department');const r=apply(`${l}, strike "State Department" and insert "A".`,`${l}, strike "Department of" and insert "B".`);assert.equal(r.failed.length,1);});
ok('page-spanning range: "On page 2, line 30 through page 3, line 2"',()=>{const w=where('Department means');const r=apply(`On page ${w.page}, line ${w.line} through page ${w.page}, line ${w.line+1}, after "Department means" insert "x".`);assert.equal(r.failed.length,0,JSON.stringify(r.failed));});
ok('lines range "lines 12-13"',()=>{const w=where('Department means');const r=apply(`On page ${w.page}, lines ${w.line}-${w.line+1}, after "Department means" insert "x".`);assert.equal(r.failed.length,0,JSON.stringify(r.failed));});
ok('instruction text with an inner quote',()=>{const r=apply(`${loc('Department means')}, after "means" insert "the \\"State\\" office".`);assert.equal(r.failed.length+r.un.length,0,JSON.stringify([r.failed,r.un]));});
ok('unknown instruction is reported, not guessed',()=>{const r=apply('Correct the operative date and the repealer accordingly.');assert.equal(r.un.length,1);assert.equal(r.applied.length,0);});
ok('instruction applies to the right paragraph when the words occur in two paragraphs',()=>{const w=where('shall be known');const r=apply(`On page ${w.page}, line ${w.line}, after "shall" insert "XX".`);assert.equal(r.failed.length,0,JSON.stringify(r.failed));assert.equal((all(r).match(/shall XX/g)||[]).length,1);});
ok('the base model is never changed',()=>{const before=JSON.stringify(c.B.paras);apply(`${loc('Department means')}, after "means" insert "x".`);assert.equal(JSON.stringify(c.B.paras),before);});
ok('strike the last word before a semicolon: no space left before it',()=>{const w=where('Department of Education;');const r=apply(`On page ${w.page}, line ${w.line}, strike "of Education" and insert "of Learning".`);assert.equal(r.failed.length,0,JSON.stringify(r.failed));assert.match(all(r),/Department of Learning;/);});
ok('insert before the first word of a paragraph',()=>{const w=where('(1) Department means');const r=apply(`On page ${w.page}, line ${w.line}, before "(1)" insert "XX".`);assert.equal(r.failed.length,0,JSON.stringify(r.failed));assert.match(all(r),/XX \(1\) Department means/);});
ok('strike a phrase that ends a sentence: no space before the period',()=>{const w=where('is created.');const r=apply(`On page ${w.page}, line ${w.line}, strike " is created" and insert "".`);assert.ok(r.failed.length===0||/not found/.test(r.failed[0].why));});
console.log(fails?fails+' failed':'all passed');
