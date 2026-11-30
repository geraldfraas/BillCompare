// Builds small synthetic bills and amendments (no PDFs needed) for tests that exercise the engine directly.
import {load} from './load.mjs';
export const ctx=load();
export const plain=x=>JSON.parse(JSON.stringify(x));
const run=(r,u=false)=>({t:r,b:false,u,s:false,r:false});
export const para=(text,style='indent',u=false)=>({style,runs:[run(text,u)]});
const BILL={firstTop:254.1,firstN:23,bodyTop:60.1,perPage:31,enactBreak:true};
const AMEND={firstTop:152.1,firstN:27,bodyTop:78.1,perPage:31,enactBreak:false};
// A bill: summary, enacting clause, then the given section paragraphs (strings; a leading style can be given as [text,style]).
export function bill(id,sections){
  const paras=[para('A BILL FOR AN ACT relating to taxes; to provide for a test.','flush'),
    para('Be it enacted by the people of the State of Nebraska,','flush')];
  for(const s of sections) paras.push(Array.isArray(s)?para(s[0],s[1]):para(s));
  return {docType:'bill',layout:{...BILL},running:[id,''],front:[],paras,author:'',note:''};
}
// An amendment with numbered instructions.
export function amendment(id,bill,instrs){
  return {docType:'amendment',layout:{...AMEND},running:[id,bill],front:[{t:`(Amendments to ${bill})`,top:100,size:10,bold:false,x:99}],
    paras:instrs.map((t,i)=>para(`${i+1}. ${t}`,'indent')),author:'',note:''};
}
export const text=m=>m.paras.map(p=>p.runs.map(r=>r.t).join(''));
