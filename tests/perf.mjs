import {load} from './load.mjs'; import vm from 'node:vm';
const c=load(); const a=await c.loadPDF((process.env.BILLS||'/mnt/user-data/uploads')+'/LB966.pdf');
// ~320 sections (about an 85-page bill): repeat the body 40 times with varied words, old vs new with some edits
const mk=(edit)=>{const m=JSON.parse(JSON.stringify(a.m)); const body=m.paras.filter(p=>!/^A BILL FOR AN ACT|^Be it enacted/.test(p.runs.map(r=>r.t).join('')));
  const out=[]; let n=1; for(let r=0;r<40;r++)for(const p of body){const t=p.runs.map(x=>x.t).join('').replace(/^(Sec\.|Section)\s*\d+\./,()=>'Sec. '+(n++)+'.').replace(/Nebraska/g,'Nebraska'+r); out.push({style:p.style,runs:[{t:edit&&r%7===0?t.replace('school','schools'):t,b:0,u:0,s:0,r:0}]});}
  m.paras=a.m.paras.slice(0,2).concat(out); return m;};
c.A=mk(false); c.B=mk(true); const t=Date.now(); const r=vm.runInContext('compareDocs(A,B)',c);
console.log('sections',r.rows.length,'stats',JSON.stringify(r.stats),'ms',Date.now()-t);
