/* ---------- page: two PDF slots, side-by-side view, change list ---------- */
const $=id=>document.getElementById(id);
const el=(tag,cls,text)=>{const e=document.createElement(tag); if(cls)e.className=cls; if(text!=null)e.textContent=text; return e;};
const APP_VERSION='dev';
const docs={old:null,new:null};            /* {name,size,model,pages,warns[]} */
let result=null;

const nums=pages=>pages.map(pg=>new Set(pg.chars.filter(x=>x.x1<=90&&x.top>=55&&x.top<=750&&/\d/.test(x.text)).map(x=>Math.round(x.top))).size);
const docId=m=>m.docType==='amendment'?((m.running[0]||'Amendment')+(m.running[1]?' to '+m.running[1]:'')):(m.running[0]||'Document');
const TYPE={bill:'Bill',amendment:'Amendment',other:'Document'};

async function readFile(file){
  const u8=new Uint8Array(await file.arrayBuffer()), pages=await PDFR.readAll(u8), model=extractModel(pages), warns=[];
  const lay=layout(model).map(p=>p.lines.length), src=nums(pages);
  if(lay.length!==src.length||lay.some((n,i)=>n!==src[i])) warns.push(`Rebuilt pagination (${lay.join(', ')} lines per page) differs from the PDF (${src.join(', ')}), so page and line numbers may be off.`);
  if(model.docType==='other') warns.push('This does not look like a bill or an amendment from the drafting system.');
  return {name:file.name,size:file.size,model,pages,warns,lay};
}
async function setDoc(which,file){
  const slot=$('slot_'+which), info=slot.querySelector('.info'); info.textContent='Reading…'; info.className='info';
  try{ docs[which]=await readFile(file); }
  catch(e){ docs[which]=null; info.textContent='Could not read this file: '+(e&&e.message||e); info.className='info err'; refresh(); return; }
  refresh();
}
function clearDoc(which){docs[which]=null; refresh();}
function swap(){[docs.old,docs.new]=[docs.new,docs.old]; refresh();}

function slotInfo(which){
  const slot=$('slot_'+which), info=slot.querySelector('.info'), d=docs[which];
  slot.classList.toggle('filled',!!d);
  if(!d){ if(!info.classList.contains('err')){info.textContent='';} return; }
  info.className='info'; info.textContent='';
  const t=el('div','dname',docId(d.model)); info.appendChild(t);
  info.appendChild(el('div','dmeta',`${TYPE[d.model.docType]} · ${d.lay.length} page${d.lay.length===1?'':'s'} · ${d.lay[0]} numbered line${d.lay[0]===1?'':'s'} on page 1 · ${d.name}`));
  const x=el('button','link','Remove'); x.onclick=()=>clearDoc(which); info.appendChild(x);
}

function fmtRange(a,b){
  if(!a) return '';
  if(a.page===b.page) return a.line===b.line?`Page ${a.page}, Line ${a.line}`:`Page ${a.page}, Lines ${a.line}-${b.line}`;
  return `Page ${a.page}, Line ${a.line} through Page ${b.page}, Line ${b.line}`;
}

/* one section as paragraphs, with the differences marked */
function renderSec(sec,side){
  const frag=document.createDocumentFragment(); let p=null, para=-1, mark=null, markH=null;
  const gapEls=ids=>ids.forEach(id=>{const g=el('span','gap '+(side==='old'?'ins':'del'));g.dataset.h=id;g.title=side==='old'?'Text was added here':'Text was removed here';p.appendChild(g);});
  for(const t of sec.toks){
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
  return frag;
}
function cell(side,sec,row){
  const c=el('div','cell '+side), h=el('div','chead');
  if(!sec){c.classList.add('empty'); c.appendChild(el('div','ph',side==='old'?'Not in the original':'Not in the revised draft')); return c;}
  h.appendChild(el('span','ctitle',sec.label));
  const rng=fmtRange(sec.firstLoc,sec.lastLoc); if(rng)h.appendChild(el('span','cloc',rng));
  if(side==='new'&&row.renum)h.appendChild(el('span','badge ren','renumbered from '+row.old.label.replace(/\s*$/,'')));
  if(side==='new'&&row.kind==='moved')h.appendChild(el('span','badge mov','moved (was '+row.old.label+')'));
  if(side==='new'&&row.replaced)h.appendChild(el('span','badge rep','rewritten'));
  if(side==='new'&&row.kind==='added')h.appendChild(el('span','badge add','new section'));
  if(side==='old'&&row.kind==='removed')h.appendChild(el('span','badge del','removed'));
  c.appendChild(h); const b=el('div','body'); b.appendChild(renderSec(sec,side)); c.appendChild(b); return c;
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
    const grid=el('div','grid'); grid.appendChild(cell('old',r.old,r)); grid.appendChild(cell('new',r.new,r)); row.appendChild(grid);
    box.appendChild(row);
  }
}

/* changes: the list on the right, and the order used by Next / Previous */
const KIND={replace:'Replaced',insert:'Inserted',delete:'Deleted',split:'Paragraph split',join:'Paragraphs joined'};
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
      const where=h.oldAt||h.newAt||'', both=h.oldAt&&h.newAt&&h.oldAt!==h.newAt?`Old: ${h.oldAt} · New: ${h.newAt}`:where;
      const det=h.kind==='replace'?`“${trunc(h.del,60)}” → “${trunc(h.ins,60)}”`:h.kind==='insert'?`+ “${trunc(h.ins,80)}”`:h.kind==='delete'?`− “${trunc(h.del,80)}”`:'';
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
  const t=items[cur].target; const els=t.h!=null?document.querySelectorAll(`#rows [data-h="${t.h}"]`):[e];
  els.forEach(x=>{x.classList.remove('flash');void x.offsetWidth;x.classList.add('flash');});
  items[cur].btn.scrollIntoView({block:'nearest'});
}

function stat(label,n,cls){const s=el('span','stat '+cls); s.appendChild(el('b',null,String(n))); s.appendChild(document.createTextNode(' '+label)); return s;}
function renderStats(){
  const s=result.stats, b=$('stats'); b.textContent='';
  const t=s.total+s.renumbered; 
  b.appendChild(el('span','total',t?`${s.total} change${s.total===1?'':'s'}`:'No differences'));
  for(const [k,l,c] of [['replace','replaced','rep'],['insert','inserted','ins'],['delete','deleted','del'],['added','section added|sections added','ins'],['removed','section removed|sections removed','del'],['moved','section moved|sections moved','mov'],['renumbered','section renumbered|sections renumbered','ren'],['split','paragraph split|paragraph splits','mov'],['join','paragraph join|paragraph joins','mov']])
    if(s[k])b.appendChild(stat(l.includes('|')?l.split('|')[s[k]===1?0:1]:l,s[k],c));
}

/* A bill and an amendment that does not replace the bill's text cannot be compared: its instructions (strike, insert at a page and line,
   or edits to another amendment) are not applied, so the comparison would only show the amendment's few words against the whole bill. */
function amendPair(){
  const O=docs.old, N=docs.new; if(!O||!N) return null;
  for(const [par,chi] of [[O,N],[N,O]]) if(childOf(chi.model,par.model)){
    const am=amendedModel(par.model,chi.model); am.parent=par; am.child=chi; am.swapped=par===N; return am;
  }
  return null;
}
function blockReason(){
  const O=docs.old, N=docs.new; if(!O||!N) return null;
  const ap=amendPair();
  if(ap){
    if(ap.unsupported.length) return `${docId(ap.child.model)} amends ${docId(ap.parent.model)}, but it contains instructions this tool does not apply yet: ${ap.unsupported.map(x=>'\u201c'+(x.length>80?x.slice(0,79)+'\u2026':x)+'\u201d').join('; ')}. Only \u201cStrike section N\u201d can be applied to an amendment so far.`;
    if(ap.missing.length) return `${docId(ap.child.model)} strikes section${ap.missing.length===1?'':'s'} ${ap.missing.join(', ')}, which ${ap.missing.length===1?'is':'are'} not in ${docId(ap.parent.model)}. Check that these are the right two files.`;
    return null;
  }
  const mixed=O.model.docType!==N.model.docType&&O.model.docType!=='other'&&N.model.docType!=='other';
  if(!mixed||replacementInfo(O.model)||replacementInfo(N.model)) return null;
  const am=(O.model.docType==='amendment'?O:N).model, bill=(O.model.docType==='amendment'?N:O).model;
  const to=am.front.map(f=>f.t).join(' ').match(/Amendments to [^(]*amendments?,?\s*(AM\d+)/i)||am.front.map(f=>f.t).join(' ').match(/\((Amendments to [^)]*)\)/i);
  const text=am.paras.map(p=>p.runs.map(r=>r.t).join('')).join(' ').replace(/\s+/g,' ').trim();
  return `${docId(am)} does not replace the text of ${docId(bill)}: it edits it by instruction (\u201c${text.length>90?text.slice(0,89)+'\u2026':text}\u201d), which this tool does not apply yet. `+
    (to?`It is also an amendment to another amendment (${/^AM\d+$/i.test(to[1])?to[1]:to[1].replace(/^Amendments to /i,'')}), which would be needed to see its effect on the bill. `:'')+
    'Only amendments that strike the original sections or everything after the enacting clause and insert new text can be compared with a bill. To compare two drafts of the same amendment, load both in the two slots.';
}
function warnings(){
  const w=[], O=docs.old, N=docs.new;
  for(const [k,d] of [['Original',O],['Revised',N]]) if(d) for(const x of d.warns) w.push(`${k}: ${x}`);
  if(O&&N){
    const mixed=O.model.docType!==N.model.docType&&O.model.docType!=='other'&&N.model.docType!=='other';
    if(!blockReason()){
      if(amendPair()&&amendPair().swapped) w.push('The amendment to the amendment is in the Original (old) slot. The comparison is shown the right way round: the amendment as it stands against the amendment as amended.');
    if(mixed&&O.model.docType==='amendment') w.push('The amendment is in the Original (old) slot and the bill in the Revised (new) slot, so the result reads backwards. Use Swap to put the bill first.');
      const key=m=>m.docType==='amendment'?m.running[1]:m.running[0];
      if(key(O.model)&&key(N.model)&&key(O.model)!==key(N.model)) w.push(`These look like different documents (${key(O.model)} and ${key(N.model)}).`);
    }
    if(O.name===N.name&&O.size===N.size) w.push('Both slots hold the same file.');
  }
  if(result&&result.extra) w.push(`The amendment has ${result.extra} other numbered instruction${result.extra===1?'':'s'} besides the replacement text; they are not applied.`);
  const b=$('warn'); b.textContent=''; b.hidden=!w.length; w.forEach(x=>b.appendChild(el('p',null,x)));
}

function refresh(){
  slotInfo('old'); slotInfo('new');
  const ready=docs.old&&docs.new;
  $('swap').disabled=!(docs.old||docs.new); $('work').hidden=!ready; $('bar').hidden=!ready; $('hint').hidden=!!ready;
  if(!ready){result=null; warnings(); $('note').hidden=true;
    $('hint').textContent=(!docs.old&&!docs.new)?'Add the original draft and the revised draft. They are compared as soon as both are in.':`Add the ${docs.old?'revised (new)':'original (old)'} draft to compare.`;
    return;}
  const why=blockReason();
  if(why){result=null; warnings(); $('note').hidden=true; $('work').hidden=true; $('bar').hidden=true; $('hint').hidden=false; $('hint').textContent=why; return;}
  const ap=amendPair();
  try{ result=ap?compareDocs(ap.parent.model,ap.model):compareDocs(docs.old.model,docs.new.model);
    if(ap){const c=docId(ap.child.model), pd=docId(ap.parent.model); result.notes=[`${c} amends ${pd} (${ap.applied.join('; ').replace(/\.$/,'')}). Compared: ${pd} as it stands, against ${pd} as amended by ${c}. Page and line numbers in the amended text are rebuilt as if the amendment were adopted; sections are not renumbered.`];}
  }
  catch(e){ $('warn').hidden=false; $('warn').appendChild(el('p',null,'The comparison failed: '+(e&&e.message||e))); $('work').hidden=true; $('bar').hidden=true; return; }
  warnings(); const nb=$('note'); nb.textContent=''; nb.hidden=!result.notes.length; result.notes.forEach(x=>nb.appendChild(el('p',null,x)));
  renderStats(); renderRows(); buildItems(); cur=-1; window.scrollTo(0,0);
  window.__result=result;
}

function wire(){
  for(const which of ['old','new']){
    const slot=$('slot_'+which), inp=slot.querySelector('input');
    slot.querySelector('.pick').onclick=()=>inp.click();
    inp.onchange=()=>{if(inp.files[0])setDoc(which,inp.files[0]); inp.value='';};
    slot.addEventListener('dragover',e=>{e.preventDefault();slot.classList.add('over');});
    slot.addEventListener('dragleave',()=>slot.classList.remove('over'));
    slot.addEventListener('drop',e=>{e.preventDefault();slot.classList.remove('over');const f=e.dataTransfer.files[0]; if(f)setDoc(which,f);});
  }
  addEventListener('dragover',e=>e.preventDefault()); addEventListener('drop',e=>e.preventDefault());
  $('swap').onclick=swap;
  $('showAll').onchange=e=>$('rows').classList.toggle('all-open',e.target.checked);
  $('prev').onclick=()=>go(cur<0?items.length-1:cur-1); $('next').onclick=()=>go(cur+1);
  addEventListener('keydown',e=>{if(e.target.closest&&e.target.closest('input,button,select,textarea')&&e.key!=='j'&&e.key!=='k')return; if(e.metaKey||e.ctrlKey||e.altKey)return; if(e.key==='j')go(cur+1); else if(e.key==='k')go(cur<0?items.length-1:cur-1);});
  document.addEventListener('mouseover',e=>{const m=e.target.closest&&e.target.closest('[data-h]'); document.querySelectorAll('.hot').forEach(x=>x.classList.remove('hot')); if(m)document.querySelectorAll(`[data-h="${m.dataset.h}"]`).forEach(x=>x.classList.add('hot'));});
  $('ver').textContent=APP_VERSION==='dev'?'':' · version '+APP_VERSION;
  refresh();
}
wire();
window.__bc={docs,setDoc,compareDocs,swap,refresh};
