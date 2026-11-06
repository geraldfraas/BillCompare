// Opens the built page in Chromium, loads two PDFs, checks the view. Usage: node tests/e2e.mjs [old.pdf new.pdf] [shot.png]
import {createRequire} from 'node:module'; const require=createRequire(import.meta.url);
const {chromium}=require('playwright'); import path from 'node:path'; import {fileURLToPath} from 'node:url'; import assert from 'node:assert/strict';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const dir=process.env.BILLS||'/mnt/user-data/uploads';
const [oldF=dir+'/LB966.pdf',newF=dir+'/LB966_Redline_110626.pdf',shot='/tmp/shot.png']=process.argv.slice(2);
const b=await chromium.launch(); const pg=await b.newPage({viewport:{width:1360,height:900},deviceScaleFactor:1});
const reqs=[],errs=[]; pg.on('request',r=>reqs.push(r.url())); pg.on('pageerror',e=>errs.push(e.message)); pg.on('console',m=>m.type()==='error'&&errs.push(m.text()));
await pg.goto('file://'+root+'/index.html');
await pg.setInputFiles('#slot_old input',oldF); await pg.setInputFiles('#slot_new input',newF);
await pg.waitForSelector('#rows .row',{timeout:15000});
const out=await pg.evaluate(()=>({stats:$('stats').innerText,warn:$('warn').hidden?'':$('warn').innerText,rows:[...document.querySelectorAll('#rows .row')].map(r=>r.className),
  items:[...document.querySelectorAll('#chgList .chg')].map(x=>x.innerText.replace(/\n/g,' | ')),foot:document.querySelector('footer').innerText,info:[...document.querySelectorAll('.info')].map(i=>i.innerText.replace(/\n/g,' | '))}));
console.log(JSON.stringify(out,null,1));
await pg.screenshot({path:shot,fullPage:false});
console.log('requests:',reqs.filter(r=>!r.startsWith('file://')).length,'errors:',errs);
await b.close();
