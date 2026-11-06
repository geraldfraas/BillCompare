import {load} from './load.mjs'; import vm from 'node:vm';
const c=load(); const a=await c.loadPDF('/mnt/user-data/uploads/LB966.pdf'), b=await c.loadPDF('/mnt/user-data/uploads/LB966_Redline_110626.pdf');
c.A=a.m;c.B=b.m;
const r=vm.runInContext(`(()=>{const L=m=>layout(m).map(p=>p.lines.length); const r=compareDocs(A,B);
 return {docType:A.docType,layA:L(A),layB:L(B),firstL:layout(A)[1].lines[0].segs.map(s=>s.text).join(''),stats:r.stats,
 rows:r.rows.map(x=>[x.kind,x.old&&x.old.label,x.new&&x.new.label,x.hunks.length,x.changed]),hunks:r.hunks}})()`,c);
console.log(JSON.stringify(r,null,1));
