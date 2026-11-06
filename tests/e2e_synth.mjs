// Visual check of word-level changes: edits the loaded LB966 model in the page and re-renders.
import {createRequire} from 'node:module'; const require=createRequire(import.meta.url);
const {chromium}=require('playwright'); import path from 'node:path'; import {fileURLToPath} from 'node:url';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..'); const dir=process.env.BILLS||'/mnt/user-data/uploads';
const b=await chromium.launch(); const pg=await b.newPage({viewport:{width:1360,height:1000}});
await pg.goto('file://'+root+'/index.html');
await pg.setInputFiles('#slot_old input',dir+'/LB966.pdf'); await pg.setInputFiles('#slot_new input',dir+'/LB966.pdf');
await pg.waitForSelector('#rows .row');
await pg.evaluate(()=>{
  const {docs,refresh}=__bc, m=JSON.parse(JSON.stringify(docs.old.model)), t=p=>p.runs.map(r=>r.t).join(''), set=(p,x)=>{p.runs=[{t:x,b:0,u:1,s:0,r:0}]};
  let i=m.paras.findIndex(p=>/^\(1\) Department means/.test(t(p))); set(m.paras[i],t(m.paras[i]).replace('State Department of Education','Nebraska Department of Education and Early Childhood'));
  i=m.paras.findIndex(p=>/^\(4\) Qualified/.test(t(p))); {const x=t(m.paras[i]),k=x.indexOf('which does not'); set(m.paras[i],x.slice(0,k).trim()); m.paras.splice(i+1,0,{style:'indent',runs:[{t:x.slice(k),b:0,u:0,s:0,r:0}]});}
  i=m.paras.findIndex(p=>/^Sec\. 3\./.test(t(p)));
  for(let k=i;k<m.paras.length;k++)if(/^Sec\.\s*\d+\./.test(t(m.paras[k])))set(m.paras[k],t(m.paras[k]).replace(/^(Sec\.\s*)(\d+)\./,(s,a,n)=>a+(+n+1)+'.'));
  i=m.paras.findIndex(p=>/^Section 1\./.test(t(p))); set(m.paras[i],t(m.paras[i]).replace('Sections 1 to 6','Sections 1 to 7'));
  i=m.paras.findIndex(p=>/^Sec\. 4\./.test(t(p))); m.paras.splice(i,0,{style:'indent',runs:[{t:'Sec. 3. Every school shall publish its menu each month.',b:0,u:1,s:0,r:0}]});
  i=m.paras.findIndex(p=>/^Sec\. 7\./.test(t(p))); set(m.paras[i],t(m.paras[i]).replace('is repealed','is hereby repealed'));
  docs.new={...docs.new,model:m,name:'edited.pdf'}; refresh();
});
console.log(await pg.evaluate(()=>$('stats').innerText.replace(/\n/g,' ')));
console.log(await pg.evaluate(()=>[...document.querySelectorAll('#chgList .chg')].map(x=>x.innerText.replace(/\n/g,' | ')).join('\n')));
await pg.click('#next'); await pg.waitForTimeout(700);
await pg.screenshot({path:'/tmp/shot2.png'}); await b.close();
