/* ---------- page: two PDF slots, side-by-side view, change list ---------- */
const $=id=>document.getElementById(id);
const el=(tag,cls,text)=>{const e=document.createElement(tag); if(cls)e.className=cls; if(text!=null)e.textContent=text; return e;};
const APP_VERSION='dev';
const docs={old:null,news:[]};            /* {name,size,model,pages,warns[],lay} ; the Revised slot holds one or several files */
let result=null;

const nums=pages=>pages.map(pg=>new Set(pg.chars.filter(x=>x.x1<=90&&x.top>=55&&x.top<=750&&/\d/.test(x.text)).map(x=>Math.round(x.top))).size);
const docId=m=>(m.docType==='amendment'||m.docType==='floor')?((m.running[0]||'Amendment')+(m.running[1]?' to '+m.running[1]:'')):(m.running[0]||'Document');
const TYPE={bill:'Bill',amendment:'Amendment',floor:'Floor amendment',other:'Document'};

async function readFile(file){
  const u8=new Uint8Array(await file.arrayBuffer()), pages=await PDFR.readAll(u8), warns=[]; let model, lay=[];
  try{ model=extractModel(pages); }catch(e){ model=extractPlain(pages); }      /* a floor amendment has no margin numbers */
  if(model.docType!=='floor'){
    lay=layout(model).map(p=>p.lines.length); const src=nums(pages);
    if(lay.length!==src.length||lay.some((n,i)=>n!==src[i])) warns.push(`Rebuilt pagination (${lay.join(', ')} lines per page) differs from the PDF (${src.join(', ')}), so page and line numbers may be off.`);
    if(model.docType==='other') warns.push('This does not look like a bill or an amendment from the drafting system.');
  }
  return {name:file.name,size:file.size,model,pages,warns,lay};
}
async function addDocs(which,files){
  const slot=$('slot_'+which), info=slot.querySelector('.info'), list=files.filter(f=>f);
  if(!list.length) return; info.textContent='Reading…'; info.className='info'; const errs=[];
  for(const f of (which==='old'?list.slice(0,1):list)){
    try{ const d=await readFile(f); if(which==='old')docs.old=d; else{ docs.news=docs.news.filter(x=>!(x.name===d.name&&x.size===d.size)); docs.news.push(d); } }
    catch(e){ errs.push(`${f.name}: ${e&&e.message||e}`); }
  }
  refresh(); if(errs.length){info.className='info err'; info.textContent='Could not read: '+errs.join(' ');}
}
function removeDoc(which,d){ if(which==='old')docs.old=null; else docs.news=docs.news.filter(x=>x!==d); refresh(); }
function swap(){ if(docs.news.length>1)return; const o=docs.old, n=docs.news[0]||null; docs.old=n; docs.news=o?[o]:[]; refresh(); }

function slotInfo(which){
  const slot=$('slot_'+which), info=slot.querySelector('.info'), list=which==='old'?(docs.old?[docs.old]:[]):docs.news;
  slot.classList.toggle('filled',list.length>0);
  if(!list.length){ if(!info.classList.contains('err')){info.textContent='';} return; }
  info.className='info'; info.textContent='';
  for(const d of list){
    const box=el('div','doc'); box.appendChild(el('div','dname',docId(d.model)));
    const pgs=d.model.docType==='floor'?d.pages.length:d.lay.length;
    box.appendChild(el('div','dmeta',`${TYPE[d.model.docType]} · ${pgs} page${pgs===1?'':'s'}${d.model.docType==='floor'?'':` · ${d.lay[0]} numbered line${d.lay[0]===1?'':'s'} on page 1`} · ${d.name}`));
    const x=el('button','link','Remove'); x.onclick=()=>removeDoc(which,d); box.appendChild(x); info.appendChild(box);
  }
}


function fmtRange(a,b){
  if(!a) return '';
  if(a.page===b.page) return a.line===b.line?`Page ${a.page}, Line ${a.line}`:`Page ${a.page}, Lines ${a.line}-${b.line}`;
  return `Page ${a.page}, Line ${a.line} through Page ${b.page}, Line ${b.line}`;
}

/* one section as paragraphs, with the differences marked */
/* Which tokens to show when a changed section is long: each change with the sentence before it and the one after it (at most CTX words
   either side). Returns null when the whole section should be shown. */
const CTX=40;
function keepSet(sec){
  const T=sec.toks, n=T.length; if(n<=90) return null;
  const sid=new Int32Array(n); let s=0, cut=false;                 /* sentence number of each token, with no gaps in the numbering */
  for(let i=0;i<n;i++){const t=T[i]; if(i&&(cut||t.brk||t.para!==T[i-1].para)){s++;} cut=(t.t==='.'&&!t.brk); sid[i]=s;}
  const first=new Map(), last=new Map(); for(let i=0;i<n;i++){if(!first.has(sid[i]))first.set(sid[i],i); last.set(sid[i],i);}
  const keep=new Uint8Array(n); let any=false;
  const mk=(i)=>{const lo=Math.max(i-CTX,first.get(Math.max(sid[i]-1,0))), hi=Math.min(i+CTX,last.get(Math.min(sid[i]+1,s))); for(let k=lo;k<=hi;k++)keep[k]=1; any=true;};
  for(let i=0;i<n;i++) if(T[i].head)keep[i]=1;
  for(let i=0;i<n;i++) if((T[i].st&&T[i].h!=null)||T[i].gaps) mk(i);
  if(sec.gapsStart) mk(0);
  if(!any) return null;
  let kept=0; for(let i=0;i<n;i++) kept+=keep[i]; return kept>0.75*n?null:keep;
}
function renderSec(sec,side,full,more){
  const keep=full?null:keepSet(sec), frag=document.createDocumentFragment(); let p=null, para=-1, mark=null, markH=null, skipped=0, lastSkipEl=null;
  const ell=n=>{const b=el('button','more','\u2026 '+n+' more word'+(n===1?'':'s')+' \u2026'); b.title='Show the whole section'; b.onclick=more; return b;};
  const gapEls=ids=>ids.forEach(id=>{const k=result.hunks[id]&&result.hunks[id].kind,g=el('span','gap '+(side==='old'?'ins':'del'));g.dataset.h=id;g.title=k==='movein'?'Text was moved here in the revised draft':k==='moveout'?'Text that stood here in the original was moved elsewhere':side==='old'?'Text was added here':'Text was removed here';p.appendChild(g);});
  const flushSkip=()=>{ if(skipped&&lastSkipEl){lastSkipEl.replaceWith(ell(skipped));} skipped=0; lastSkipEl=null; };
  for(let ti=0;ti<sec.toks.length;ti++){
    const t=sec.toks[ti];
    if(keep&&!keep[ti]){
      if(!t.brk) skipped++;
      if(!lastSkipEl){ if(!p||t.para!==para){para=t.para;p=el('p');frag.appendChild(p);} lastSkipEl=el('span'); p.appendChild(lastSkipEl); mark=null; markH=null; }
      continue;
    }
    if(lastSkipEl) flushSkip();
    if(t.para!==para){para=t.para;p=el('p');frag.appendChild(p);mark=null;markH=null; if(para===0&&sec.gapsStart)gapEls(sec.gapsStart);}
    if(t.brk){
      if(t.st){const b=el('span','pil '+t.st,PIL);b.dataset.h=t.h;b.title=t.st==='ins'?'A paragraph begins here; in the other draft the text runs on':'A paragraph begins here; in the other draft the text runs on';p.insertBefore(b,p.firstChild);}
      continue;
    }
    const inH=t.st&&t.h!=null;
    const node=el('span',[t.b&&'b',t.u&&'u',t.s&&'src'].filter(Boolean).join(' '),t.t); if(t.s)node.title='Struck through in this draft';
    const space=t.sp&&p.lastChild?' ':'';
    if(inH){
      if(mark&&markH===t.h){mark.appendChild(document.createTextNode(space));mark.appendChild(node);}
      else{if(space)p.appendChild(document.createTextNode(space)); mark=el('mark',t.st);mark.dataset.h=t.h;mark.appendChild(node);p.appendChild(mark);markH=t.h;}
    }else{
      mark=null;markH=null; if(space)p.appendChild(document.createTextNode(space)); p.appendChild(node);
    }
    if(t.gaps){mark=null;markH=null;gapEls(t.gaps);}
  }
  flushSkip();
  return frag;
}
function cell(side,sec,row,full,more){
  const c=el('div','cell '+side), h=el('div','chead');
  if(!sec){c.classList.add('empty'); c.appendChild(el('div','ph',side==='old'?'Not in the original':'Not in the revised draft')); return c;}
  h.appendChild(el('span','ctitle',sec.label));
  const rng=fmtRange(sec.firstLoc,sec.lastLoc); if(rng)h.appendChild(el('span','cloc',rng));
  if(side==='new'&&row.renum)h.appendChild(el('span','badge ren','renumbered from '+row.old.label.replace(/\s*$/,'')));
  if(side==='new'&&row.kind==='moved')h.appendChild(el('span','badge mov','moved (was '+row.old.label+')'));
  if(side==='new'&&row.replaced)h.appendChild(el('span','badge rep','rewritten'));
  if(side==='new'&&row.kind==='added')h.appendChild(el('span','badge add','new section'));
  if(side==='old'&&row.kind==='removed')h.appendChild(el('span','badge del','removed'));
  c.appendChild(h); const b=el('div','body'); b.appendChild(renderSec(sec,side,full,more)); c.appendChild(b); return c;
}
function renderRows(){
  const box=$('rows'); box.textContent='';
  for(const r of result.rows){
    const sec=r.new||r.old, name=sec.label;
    const row=el('section','row '+r.kind+(r.changed?' changed':' same')); row.id='row'+r.n; row.dataset.row=r.n;
    if(r.kind==='stub'){
      row.appendChild(el('div','stubline',`${r.old.label} moved: it is now ${r.to.label}`)); box.appendChild(row); continue;
    }
    if(!r.changed){
      const b=el('button','unch'); b.appendChild(el('span','caret','▸'));
      b.appendChild(el('span','ctitle',name)); b.appendChild(el('span','cloc','unchanged · '+(fmtRange(r.new.firstLoc,r.new.lastLoc)||'cover page')));
      b.onclick=()=>row.classList.toggle('open'); row.appendChild(b);
    }
    const grid=el('div','grid'); row.appendChild(grid);
    const build=full=>{grid.textContent=''; const whole=full||$('fullText').checked||!r.changed||r.kind==='added'||r.kind==='removed', more=()=>build(true);
      grid.appendChild(cell('old',r.old,r,whole,more)); grid.appendChild(cell('new',r.new,r,whole,more));};
    build(false);
    box.appendChild(row);
  }
}

/* changes: the list on the right, and the order used by Next / Previous */
const KIND={replace:'Replaced',insert:'Inserted',delete:'Deleted',split:'Paragraph split',join:'Paragraphs joined',movein:'Passage moved'};
let items=[], cur=-1;
function trunc(s,n){return s.length>n?s.slice(0,n-1)+'…':s;}
function buildItems(){
  items=[]; const list=$('chgList'); list.textContent='';
  const byRow=new Map(result.rows.map(r=>[r.n,[]])); for(const h of result.hunks)byRow.get(h.row).push(h);
  const add=(row,cls,label,detail,target)=>{
    const b=el('button','chg '+cls); b.appendChild(el('span','ck',label)); if(detail)b.appendChild(el('span','cd',detail));
    const k=items.length; b.onclick=()=>go(k); b.dataset.k=k; list.appendChild(b); items.push({target,btn:b});
  };
  let ren=[]; 
  for(const r of result.rows){
    if(!r.changed)continue; const name=(r.new||r.old).label;
    if(r.kind==='added'){add(r,'add','Section added',name,{row:r.n});continue;}
    if(r.kind==='removed'){add(r,'del','Section removed',name,{row:r.n});continue;}
    if(r.kind==='stub')continue;
    if(r.kind==='moved')add(r,'mov','Section moved',`${r.old.label} is now ${r.new.label}`,{row:r.n});
    if(r.renum)ren.push(r);
    for(const h of byRow.get(r.n)){
      if(h.kind==='moveout')continue;                                  /* a move is listed once, at the place it moved to */
      let where=h.oldAt||h.newAt||'', both=h.oldAt&&h.newAt&&h.oldAt!==h.newAt?`Old: ${h.oldAt} · New: ${h.newAt}`:where;
      if(h.kind==='movein'){const o=result.hunks[h.pair], ro=result.rows[o.row]; both=`Old: ${o.oldAt} · New: ${h.newAt}`; if(o.row!==h.row)h.from=(ro.old||ro.new).label;}
      const det=h.kind==='movein'?`“${trunc(h.ins,80)}”${h.from?' (from '+h.from.replace(/\.$/,'')+')':''}`:h.kind==='replace'?`“${trunc(h.del,60)}” → “${trunc(h.ins,60)}”`:h.kind==='insert'?`+ “${trunc(h.ins,80)}”`:h.kind==='delete'?`− “${trunc(h.del,80)}”`:'';
      const b=el('button','chg '+h.kind); b.appendChild(el('span','ck',KIND[h.kind]+' · '+name));
      if(det)b.appendChild(el('span','cd',det)); b.appendChild(el('span','cw',both));
      const k=items.length; b.onclick=()=>go(k); list.appendChild(b); items.push({target:{h:h.id},btn:b});
    }
  }
  if(ren.length){
    const b=el('button','chg ren'); b.appendChild(el('span','ck','Renumbered sections ('+ren.length+')'));
    b.appendChild(el('span','cd',ren.map(r=>r.old.label.replace(/\.$/,'').replace(/^Section/,'Sec.')+' → '+r.new.label.replace(/\.$/,'').replace(/^Section/,'Sec.')).join(', ')));
    const k=items.length; b.onclick=()=>go(k); list.appendChild(b); items.push({target:{row:ren[0].n},btn:b});
  }
  if(!items.length)list.appendChild(el('p','none','No differences found.'));
}
function targetEl(t){
  if(t.h!=null)return document.querySelector(`#rows .cell.new [data-h="${t.h}"]`)||document.querySelector(`#rows [data-h="${t.h}"]`);
  return document.getElementById('row'+t.row);
}
function go(k){
  if(!items.length)return; cur=(k+items.length)%items.length;
  items.forEach((it,i)=>it.btn.classList.toggle('cur',i===cur));
  const e=targetEl(items[cur].target); if(!e)return;
  e.scrollIntoView({block:'center',behavior:'smooth'});
  document.querySelectorAll('.flash').forEach(x=>x.classList.remove('flash'));
  const t=items[cur].target, pr=t.h!=null&&result.hunks[t.h]&&result.hunks[t.h].pair; const els=t.h!=null?document.querySelectorAll(`#rows [data-h="${t.h}"]${pr!=null?`,#rows [data-h="${pr}"]`:''}`):[e];
  els.forEach(x=>{x.classList.remove('flash');void x.offsetWidth;x.classList.add('flash');});
  items[cur].btn.scrollIntoView({block:'nearest'});
}

function stat(label,n,cls){const s=el('span','stat '+cls); s.appendChild(el('b',null,String(n))); s.appendChild(document.createTextNode(' '+label)); return s;}
function renderStats(){
  const s=result.stats, b=$('stats'); b.textContent='';
  const t=s.total+s.renumbered; 
  b.appendChild(el('span','total',t?`${s.total} change${s.total===1?'':'s'}`:'No differences'));
  for(const [k,l,c] of [['replace','replaced','rep'],['insert','inserted','ins'],['delete','deleted','del'],['added','section added|sections added','ins'],['removed','section removed|sections removed','del'],['moved','section moved|sections moved','mov'],['renumbered','section renumbered|sections renumbered','ren'],['pmoved','passage moved|passages moved','mov'],['split','paragraph split|paragraph splits','mov'],['join','paragraph join|paragraph joins','mov']])
    if(s[k])b.appendChild(stat(l.includes('|')?l.split('|')[s[k]===1?0:1]:l,s[k],c));
}

/* A bill and an amendment that does not replace the bill's text cannot be compared as two drafts: its few words would be set against the whole bill. */
function blockReason(O,N){
  const mixed=O.docType!==N.docType&&O.docType!=='other'&&N.docType!=='other';
  if(!mixed||replacementInfo(O)||replacementInfo(N)) return null;
  const am=O.docType==='amendment'?O:N, bill=O.docType==='amendment'?N:O;
  return `${docId(am)} does not replace the text of ${docId(bill)}. Put the text being amended in Original and the amendment in Revised, and it will be applied; the other way round cannot be compared.`;
}
function warnings(plan){
  const w=[], O=docs.old, N=docs.news;
  if(typeof DecompressionStream==='undefined'||typeof Blob==='undefined'||!Blob.prototype.stream) w.push('This browser is too old to read the PDFs here. Use a current Chrome, Edge or Firefox, or Safari 16.4 or later.');
  for(const [k,d] of [['Original',O],...N.map(d=>['Revised',d])]) if(d) for(const x of d.warns) w.push(`${k}: ${x}`);
  if(O&&N.length){
    const key=m=>modelOf(m);
    for(const d of N) if(key(O.model)&&key(d.model)&&key(O.model)!==key(d.model)) w.push(`${docId(d.model)} and ${docId(O.model)} look like different documents (${key(d.model)} and ${key(O.model)}).`);
    if(N.length===1&&O.name===N[0].name&&O.size===N[0].size) w.push('Both slots hold the same file.');
    if(plan&&plan.mode==='drafts'&&O.model.docType==='amendment'&&N[0].model.docType==='bill'&&replacementInfo(O.model)) w.push('The amendment is in the Original (old) slot and the bill in the Revised (new) slot, so the result reads backwards. Use Swap to put the bill first.');
    if(plan) for(const x of plan.warns) w.push(x);
  }
  if(result&&result.extra) w.push(`The amendment has ${result.extra} other numbered instruction${result.extra===1?'':'s'} besides the replacement text; they are not applied.`);
  const b=$('warn'); b.textContent=''; b.hidden=!w.length; w.forEach(x=>b.appendChild(el('p',null,x)));
}

function refresh(){
  slotInfo('old'); slotInfo('new');
  const ready=docs.old&&docs.news.length;
  $('swap').disabled=!(docs.old||docs.news.length)||docs.news.length>1; $('work').hidden=!ready; $('bar').hidden=!ready; $('hint').hidden=!!ready;
  if(!ready){result=null; warnings(null); $('note').hidden=true;
    $('hint').textContent=(!docs.old&&!docs.news.length)?'Add the original draft and the revised draft. They are compared as soon as both are in. To see what amendments do, put the bill or amendment being amended in Original and the amendment(s) in Revised.':`Add the ${docs.old?'revised (new)':'original (old)'} ${docs.old?'draft or amendment(s)':'draft'} to compare.`;
    return;}
  const blocked=m=>{result=null; warnings(null); $('note').hidden=true; $('work').hidden=true; $('bar').hidden=true; $('hint').hidden=false; $('hint').textContent=m;};
  let plan;
  try{
    plan=planCompare(docs.old.model,docs.news.map(d=>d.model));
    if(!plan.block&&plan.mode==='drafts') plan.block=blockReason(plan.old,plan.new);
    if(plan.block){blocked(plan.block);return;}
    const skipStd=$('stdSkip').checked; result=compareDocs(plan.old,plan.new,{skipStd}); result.notes=plan.mode==='stack'?plan.notes:result.notes;
    if(skipStd&&!result.replace&&[plan.old,plan.new].some(m=>m.docType==='bill')) result.notes.push('Not compared, as standard language: the cover page, the summary (\u201cA BILL FOR AN ACT \u2026\u201d) and the enacting clause (\u201cBe it enacted \u2026\u201d).');
  }
  catch(e){ $('warn').hidden=false; $('warn').appendChild(el('p',null,'The comparison failed: '+(e&&e.message||e))); $('work').hidden=true; $('bar').hidden=true; return; }
  warnings(plan); const nb=$('note'); nb.textContent=''; nb.hidden=!result.notes.length; result.notes.forEach(x=>nb.appendChild(el('p',null,x)));
  if(!refresh.shown){refresh.shown=true;$('help').open=false;}
  renderStats(); renderRows(); buildItems(); cur=-1; window.scrollTo(0,0);
  window.__result=result;
}

function wire(){
  for(const which of ['old','new']){
    const slot=$('slot_'+which), inp=slot.querySelector('input');
    slot.querySelector('.pick').onclick=()=>inp.click();
    inp.onchange=()=>{addDocs(which,[...inp.files]); inp.value='';};
    slot.addEventListener('dragover',e=>{e.preventDefault();slot.classList.add('over');});
    slot.addEventListener('dragleave',()=>slot.classList.remove('over'));
    slot.addEventListener('drop',e=>{e.preventDefault();slot.classList.remove('over');addDocs(which,[...e.dataTransfer.files]);});
  }
  addEventListener('dragover',e=>e.preventDefault()); addEventListener('drop',e=>e.preventDefault());
  $('swap').onclick=swap;
  $('stdSkip').onchange=refresh;
  $('fullText').onchange=()=>{if(result){renderRows();buildItems();}};
  $('showAll').onchange=e=>$('rows').classList.toggle('all-open',e.target.checked);
  $('prev').onclick=()=>go(cur<0?items.length-1:cur-1); $('next').onclick=()=>go(cur+1);
  addEventListener('keydown',e=>{if(e.target.closest&&e.target.closest('input,button,select,textarea')&&e.key!=='j'&&e.key!=='k')return; if(e.metaKey||e.ctrlKey||e.altKey)return; if(e.key==='j')go(cur+1); else if(e.key==='k')go(cur<0?items.length-1:cur-1);});
  document.addEventListener('mouseover',e=>{const m=e.target.closest&&e.target.closest('[data-h]'); document.querySelectorAll('.hot').forEach(x=>x.classList.remove('hot')); if(m){const pr=result&&result.hunks[m.dataset.h]&&result.hunks[m.dataset.h].pair; document.querySelectorAll(`[data-h="${m.dataset.h}"]${pr!=null?`,[data-h="${pr}"]`:''}`).forEach(x=>x.classList.add('hot'));}});
  $('ver').textContent=APP_VERSION==='dev'?'':' · version '+APP_VERSION;
  refresh();
}
wire();
window.__bc={docs,addDocs,compareDocs,planCompare,swap,refresh};
