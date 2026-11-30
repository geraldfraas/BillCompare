/* ---------- amendments: apply their instructions to the text they amend ----------
   Three kinds of amendment are understood:
     replace  "1. Strike the original sections and insert the following new sections:"  (the amendment IS the new text; see replacementInfo)
     instr    numbered instructions: "Strike section N." / "On page P, line L, after "x" insert "y"." / strike / strike and insert /
              "strike beginning with "a" through "b""
     floor    a floor amendment typed without margin numbers: "In AM2855, insert the following: a) Sec. 2, line 8 after "x" insert ..."
              (it adds instructions to the amendment it names, so they are applied in that amendment's pass).
   Page and line numbers in an instruction refer to the text being amended as it stands (the amendment as printed, or the bill), not to
   the text after earlier instructions, so every instruction of one pass is located first and the edits are made afterwards. */
const qnorm=s=>s.replace(/[“”„]/g,'"').replace(/[‘’]/g,"'").replace(/ /g,' ');
const paraText=p=>p.runs.map(r=>r.t).join('');

/* what an amendment document is, and which document it amends */
function amendInfo(m){
  const id=(m.running&&m.running[0])||'', ft=qnorm((m.front||[]).map(f=>f.t).join(' ')+' '+(m.plain||'').slice(0,300));
  const tm=ft.match(/\((?:Floor )?Amendments?\s+to\s+(?:Standing Committee amendments?,?\s*)?(AM\d+|FA\d+)\)/i)||ft.match(/Amendments?\s+to\s+Standing Committee amendments?,?\s*(AM\d+)/i);
  const info={id,target:tm?tm[1].toUpperCase():null,kind:'draft',ops:[],unsupported:[]};
  if(m.docType==='floor'){
    info.kind='floor';
    const t=qnorm(m.plain), im=t.match(/In\s+(AM\d+|FA\d+)\s*,\s*insert the following:?\s*([\s\S]*)$/i);
    if(im){info.target=im[1].toUpperCase(); parseFloorItems(im[2],info);} else info.unsupported.push(t.replace(/\s+/g,' ').slice(0,120));
    return info;
  }
  if(m.docType!=='amendment') return info;
  if(replacementInfo(m)){info.kind='replace';return info;}
  info.kind='instr';
  for(const p of m.paras){const t=qnorm(paraText(p)).replace(/\s+/g,' ').trim(); if(/^\d+\.\s/.test(t)) parseInstr(t.replace(/^\d+\.\s*/,''),info);}
  return info;
}
const FIXWORD=new Set(['the','and','internal','cross','cross-reference','cross-references','reference','references','repealer']);
const secList=txt=>{const out=[]; for(const part of txt.replace(/\band\b/gi,',').split(',')){const r=part.trim().match(/^(\d+)(?:\s*to\s*(\d+))?$/i); if(!r)return null; for(let n=+r[1];n<=+(r[2]||r[1]);n++)out.push(n);} return out;};
function parseInstr(t,info){
  let m=t.match(/^Strike\s+sections?\s+([\d,\s]+(?:(?:and|to)\s*\d+[\d,\s]*)*?)\.?$/i), ns=m&&secList(m[1].replace(/\s*\.$/,''));
  if(ns){info.ops.push({op:'strikeSections',nums:ns,text:t});return;}
  m=t.match(/^Renumber\s+the\s+remaining\s+(sections|subsections|paragraphs|subdivisions)((?:\s+and\s+correct\s+[A-Za-z\- ]+?)?)\s+accordingly\.?$/i);
  if(m){
    /* what may follow "and correct": references, cross-references, internal references, the repealer */
    const ok=m[2].replace(/\s+and\s+correct\s+/i,' ').split(/\s+/).filter(Boolean).every(w=>FIXWORD.has(w.toLowerCase()));
    if(!ok){info.unsupported.push(t);return;}
    const level=m[1].toLowerCase(), repealer=/repealer/i.test(m[2]);
    info.ops.push(level==='sections'?{op:'renumber',repealer,text:t}:{op:'renumberLevel',level,repealer,text:t});
    return;
  }
  m=t.match(/^On page (\d+),\s*lines?\s*(\d+)(?:\s*[-–]\s*(\d+))?(?:\s+through\s+page\s+(\d+),\s*line\s+(\d+))?,?\s*([\s\S]*)$/i);
  if(m){
    const loc={p1:+m[1],l1:+m[2],p2:m[4]?+m[4]:+m[1],l2:m[5]?+m[5]:(m[3]?+m[3]:+m[2])}, r=m[6].trim(); let x;
    if((x=r.match(/^(after|before)\s+"([^"]+)"\s+insert\s+"([\s\S]*)"\.?$/i))) info.ops.push({op:'edit',how:x[1].toLowerCase(),loc,a:x[2],b:x[3],text:t});
    else if((x=r.match(/^strike\s+"([^"]+)"\s+and\s+insert\s+"([\s\S]*)"\.?$/i))) info.ops.push({op:'edit',how:'replace',loc,a:x[1],b:x[2],text:t});
    else if((x=r.match(/^strike\s+"([^"]+)"\.?$/i))) info.ops.push({op:'edit',how:'strike',loc,a:x[1],text:t});
    else if((x=r.match(/^strike\s+beginning\s+with\s+"([^"]+)"\s+through\s+"([^"]+)"(?:\s+and\s+insert\s+"([\s\S]*)")?\.?$/i))) info.ops.push({op:'edit',how:'range',loc,a:x[1],a2:x[2],b:x[3]||'',text:t});
    else info.unsupported.push(t);
    return;
  }
  info.unsupported.push(t);
}
function parseFloorItems(body,info){
  const parts=body.replace(/\s+/g,' ').split(/(?:^|[\s"])[a-z]\)\s+(?=Sec\.)/i).map(s=>s.trim()).filter(Boolean);
  for(const it of parts){
    const m=it.match(/^Sec\.\s*(\d+),\s*line\s*(\d+)\s+(after|before)\s+"([^"]+)"\s+insert\s+(?:the following:\s*)?"([\s\S]*)$/i);
    if(!m){info.unsupported.push(it.slice(0,120));continue;}
    const b=m[5].replace(/[".\s]+$/,'');          /* closing quotes of the item (and of the whole amendment) */
    info.ops.push({op:'edit',how:m[3].toLowerCase(),loc:{sec:+m[1],l1:+m[2]},a:m[4],b,text:`Sec. ${m[1]}, line ${m[2]} ${m[3]} “${m[4]}” insert “${b}”`});
  }
}

/* character range of every numbered line: global line -> {para,s,e}; plus (page,line) -> global line */
function lineMap(m){
  const lines=[]; m.paras.forEach((p,pi)=>{
    let off=0; for(const L of wrapPara(p)){
      let s=null,e=off; for(const tk of L.toks){off+=tk.gap.length; if(s===null)s=off; off+=tk.cells.length; e=off;}
      lines.push({para:pi,s:s===null?off:s,e});
    }});
  const at=new Map(); let g=0; for(const pg of layout(m)) for(const L of pg.lines){at.set(pg.n+':'+L.num,g);g++;}
  return {lines,at};
}
const reOf=a=>new RegExp(qnorm(a).trim().replace(/[.*+?^${}()|[\]\\]/g,'\\$&').replace(/\s+/g,' {1,2}'),'g');
function findAll(text,a,s,e){                             /* every occurrence of a that starts in [s,e) */
  const re=reOf(a), out=[]; let x; while((x=re.exec(text))){ if(x.index>=s&&x.index<e) out.push({start:x.index,end:x.index+x[0].length}); if(x.index>=e)break; re.lastIndex=x.index+1; }
  return out;
}
const findIn=(text,a,s,e)=>findAll(text,a,s,e)[0]||null;
/* edit one paragraph's runs: replace [start,end) with text (new text is underlined) */
function spliceRuns(p,start,end,ins){
  const out=[]; let pos=0, placed=false;
  const put=(t,r)=>{if(t)out.push({t,b:!!r.b,u:!!r.u,s:!!r.s,r:!!r.r});};
  const mk=()=>{if(!placed&&ins){out.push({t:ins,b:false,u:true,s:false,r:false});} placed=true;};
  for(const r of p.runs){
    const a=pos,b=pos+r.t.length; pos=b;
    if(b<=start){put(r.t,r);continue;} if(a>=end&&placed){put(r.t,r);continue;}
    if(a<start)put(r.t.slice(0,start-a),r);
    mk();
    if(b>end)put(r.t.slice(end-a),r);
  }
  mk();
  const m=[]; for(const r of out){const l=m[m.length-1]; if(l&&l.b===r.b&&l.u===r.u&&l.s===r.s&&l.r===r.r)l.t+=r.t; else m.push(r);} p.runs=m;
}

/* apply a list of ops to model P (not changed); returns {model,applied,failed} */
function applyOps(P,ops){
  const LM=lineMap(P), texts=P.paras.map(paraText), applied=[], failed=[], edits=[], drop=new Set();
  const secAt=[]; let cur=null; P.paras.forEach((p,i)=>{const h=i&&qnorm(texts[i]).trim().match(HEAD); if(h)cur=+h[1]; secAt.push(cur);});
  let renumber=null; const levelOps=[], notes=[];
  for(const o of ops){
    if(o.op==='renumber'){renumber=o;continue;}
    if(o.op==='renumberLevel'){levelOps.push(o);continue;}
    if(o.op==='strikeSections'){
      const have=new Set(secAt.filter(x=>x!=null)), miss=o.nums.filter(n=>!have.has(n));
      if(miss.length){failed.push({text:o.text,why:`section${miss.length===1?'':'s'} ${miss.join(', ')} not found`});continue;}
      P.paras.forEach((p,i)=>{if(i&&secAt[i]!=null&&o.nums.includes(secAt[i]))drop.add(i);}); applied.push(o.text); continue;
    }
    /* locate the lines */
    let region=null, note='';
    if(o.loc.sec!=null){                                    /* "Sec. 2, line 8": line 8 of the page where Section 2 is */
      const cand=[]; for(let g=0;g<LM.lines.length;g++){const L=LM.lines[g]; if(secAt[L.para]===o.loc.sec){const fs=findAll(texts[L.para],o.a,L.s,L.e); if(fs.length)cand.push({g,para:L.para,f:fs[0],all:fs.length});}}
      const pl=[...LM.at.entries()]; const lineOf=g=>{const k=pl.find(([,v])=>v===g); return k?+k[0].split(':')[1]:-1;};
      const onLine=cand.filter(c=>lineOf(c.g)===o.loc.l1);
      if(onLine.length&&onLine[0].all>1){failed.push({text:o.text,why:`\u201c${o.a}\u201d appears ${onLine[0].all} times on line ${o.loc.l1}, so the instruction does not say which`});continue;}
      let hit=onLine[0]; if(!hit&&cand.length===1){hit=cand[0];note=` (found on line ${lineOf(hit.g)}, not line ${o.loc.l1})`;}
      if(!hit){failed.push({text:o.text,why:cand.length?`“${o.a}” is in section ${o.loc.sec} more than once and not on line ${o.loc.l1}`:`“${o.a}” not found in section ${o.loc.sec}`});continue;}
      region={para:hit.para,f:hit.f};
    }else{
      let g1=LM.at.get(o.loc.p1+':'+o.loc.l1), g2=LM.at.get(o.loc.p2+':'+o.loc.l2);
      if(g1==null||g2==null){failed.push({text:o.text,why:`page ${o.loc.p1}, line ${o.loc.l1} does not exist in the text`});continue;}
      const hits=[]; for(let g=g1;g<=g2;g++){const L=LM.lines[g]; for(const f of findAll(texts[L.para],o.a,L.s,L.e)) hits.push({para:L.para,f});}
      if(hits.length>1){failed.push({text:o.text,why:`\u201c${o.a}\u201d appears ${hits.length} times on page ${o.loc.p1}, line ${o.loc.l1}${g2>g1?' to '+o.loc.l2:''}, so the instruction does not say which`});continue;}
      if(hits.length) region=hits[0];
      if(!region){failed.push({text:o.text,why:`“${o.a}” not found on page ${o.loc.p1}, line ${o.loc.l1}${g2>g1?' to '+o.loc.l2:''}`});continue;}
    }
    const T=texts[region.para], {start,end}=region.f; let e;
    const pn=/[,;:.)]/;
    if(o.how==='after'){const sp=(T[end-1]===' '||pn.test(o.b[0]))?'':' ', tail=(end<T.length&&!/[\s,;:.)]/.test(T[end]))?' ':''; e={para:region.para,start:end,end,ins:sp+o.b+tail};}
    else if(o.how==='before'){const lead=(start>0&&!/[\s(]/.test(T[start-1]))?' ':''; e={para:region.para,start,end:start,ins:lead+o.b+' '};}
    else if(o.how==='replace') e={para:region.para,start,end,ins:o.b};
    else if(o.how==='strike') e={para:region.para,start,end,ins:'',clean:true};
    else{   /* range */
      const re=reOf(o.a2); re.lastIndex=start; let x; while((x=re.exec(T))&&x.index<end)re.lastIndex=x.index+1;
      const r2=reOf(o.a2); r2.lastIndex=start; const y=r2.exec(T);
      if(!y){failed.push({text:o.text,why:`“${o.a2}” not found after “${o.a}” in the same paragraph`});continue;}
      e={para:region.para,start,end:y.index+y[0].length,ins:o.b,clean:!o.b};
    }
    edits.push(e); applied.push(o.text+note);
  }
  /* overlapping edits in one paragraph are a conflict */
  edits.sort((a,b)=>a.para-b.para||b.start-a.start);
  for(let i=1;i<edits.length;i++) if(edits[i].para===edits[i-1].para&&edits[i].end>edits[i-1].start){failed.push({text:'two instructions change the same words',why:'they overlap'});edits.splice(i,1);i--;}
  const paras=P.paras.map(p=>({style:p.style,runs:p.runs.map(r=>({...r}))}));
  for(const e of edits){
    spliceRuns(paras[e.para],e.start,e.end,e.ins);
    if(e.clean){const p=paras[e.para]; const t=paraText(p).replace(/ {2,}(?! )/g,m=>m).replace(/(?<=[^.]) {2,}/g,' ').replace(/ +([,;:.])/g,'$1'); if(t!==paraText(p)) p.runs=[{t,b:false,u:false,s:false,r:false}];}
  }
  let out=paras.filter((p,i)=>!drop.has(i));
  /* "Renumber the remaining subsections/paragraphs accordingly": only the sections this pass changed, and before the sections themselves
     are renumbered (the section numbers used here are the ones in the text being amended) */
  const touched=new Set(edits.map(e=>secAt[e.para]).filter(x=>x!=null));
  for(const o of levelOps){
    if(!touched.size){failed.push({text:o.text,why:'no section was changed by the instructions before it, so it is not clear which section to renumber'});continue;}
    const r=renumberLevel(out,touched,o.level); out=r.paras;
    r.failed.forEach(why=>failed.push({text:o.text,why}));
    if(!r.failed.length) applied.push(o.text.replace(/\.$/,'')+(r.changed.length?` (${o.level} of section ${r.changed.join(', ')})`:' (the numbering was already in order)'));
    r.notes.forEach(n=>notes.push(n));
    if(o.repealer) notes.push('The repealer (the list of sections repealed) is not changed by this tool; check it against the sections that were changed.');
  }
  if(renumber){out=renumberSections(out); applied.push(renumber.text.replace(/\.$/,''));
    if(renumber.repealer) notes.push('The repealer (the list of sections repealed) is not changed by this tool; check it against the sections that were changed.');}
  return {model:{...P,paras:out},applied,failed,notes};
}

/* Renumber the leading "(1)", "(2)" ... (subsections) or "(a)", "(b)" ... (paragraphs) of the sections in `secNums` so that they run in
   order again after one was struck. Conservative: a section is renumbered only when its markers are strictly increasing and start at
   (1) or (a); anything else is reported and left alone. References inside the text ("subsection (3) of this section") are NOT changed,
   and the result says so. Paragraph markers restart under each subsection. Subdivisions "(i)" are not handled (roman numerals cannot be
   told from the letter i). */
function renumberLevel(paras,secNums,level){
  const out={paras:paras.map(p=>({style:p.style,runs:p.runs.map(r=>({...r}))})),changed:[],failed:[],notes:[]};
  if(level==='subdivisions'){out.failed.push('subdivisions (i), (ii) ... are not renumbered by this tool');return out;}
  const num=level==='subsections', P=out.paras, txt=p=>paraText(p).replace(/ /g,' ');
  /* the first marker of a section usually follows the section heading or the statute number on the same line: "Sec. 3. (1)", "77-2716. (1)" */
  const LEAD=String.raw`^(\s*(?:(?:(?:Section|Sec\.)\s*\d+\.\s*)|(?:\d+-\d[\d,]*(?:\.\d+)?\.\s+))?\()`;
  const NUM=new RegExp(LEAD+String.raw`(\d+)(\)\s)`), LET=new RegExp(LEAD+String.raw`([a-z])(\)\s)`);
  let sec=null; const bySec=new Map();                        /* section number -> list of runs of markers [{p,off,len,v}] */
  let group=null;
  P.forEach((p,i)=>{
    const t=txt(p), h=i&&qnorm(t).trim().match(HEAD);
    if(h){sec=+h[1]; bySec.set(sec,[]); group=null;}
    if(sec==null||!secNums.has(sec))return;
    const nm=t.match(NUM);
    if(nm){ if(num){ if(!group||group.kind!=='n'){group={kind:'n',items:[]}; bySec.get(sec).push(group);} group.items.push({p,off:nm[1].length,len:nm[2].length,v:+nm[2]}); } else group=null; return; }
    if(!num){ const lm=t.match(LET); if(lm){ if(!group)group={kind:'l',items:[]},bySec.get(sec).push(group); group.items.push({p,off:lm[1].length,len:1,v:lm[2].charCodeAt(0)-96}); } }
  });
  for(const [n,groups] of bySec){
    if(!secNums.has(n))continue;
    for(const g of groups){
      const vs=g.items.map(x=>x.v);
      if(vs.length<2&&vs[0]===1)continue;
      let inc=true; for(let i=1;i<vs.length;i++) if(vs[i]<=vs[i-1]) inc=false;
      if(!inc||vs[0]!==1){ out.failed.push(`section ${n}: the ${num?'subsection':'paragraph'} markers ${g.items.map(x=>'('+(num?x.v:String.fromCharCode(96+x.v))+')').join(' ')} are not in an order this tool can renumber`); continue; }
      if(vs.every((v,i)=>v===i+1))continue;
      g.items.forEach((x,i)=>{ if(x.v!==i+1) setRange(x.p,x.off,x.off+x.len,num?String(i+1):String.fromCharCode(97+i)); });
      if(!out.changed.includes(n)) out.changed.push(n);
    }
  }
  if(out.changed.length&&P.some(p=>/\b(?:subsections?|paragraphs?|subdivisions?)\s*\(/i.test(txt(p))))
    out.notes.push('References in the text to subsections or paragraphs by number (for example “subsection (3) of this section”) were not changed when they were renumbered; check them.');
  return out;
}

/* ---------- a stack of amendments, applied in order to the Original ----------
   docs: [{model,name}]. Replacement amendments become the current text; instruction and floor amendments edit it. */
function applyStack(base,docs){
  const infos=docs.map(d=>({d,i:amendInfo(d.model)})), ids=new Set(infos.map(x=>x.i.id)), steps=[], warns=[], failed=[], unsupported=[], mismatch=[], notes=[];
  /* order: an amendment comes after the one it amends */
  const left=infos.slice(), ordered=[];
  while(left.length){
    const k=left.findIndex(x=>!x.i.target||!left.some(y=>y!==x&&y.i.id===x.i.target)); const x=left.splice(k<0?0:k,1)[0]; ordered.push(x);
  }
  let cur=base, curId=(base.running&&base.running[0])||'';
  for(let k=0;k<ordered.length;k++){
    const {d,i}=ordered[k];
    if(i.kind==='replace'){cur=d.model; curId=i.id; steps.push({id:i.id,desc:['replaces the text with its own ('+i.id+')']});continue;}
    if(i.kind==='draft'){warns.push(`${i.id||d.name} is not an amendment this tool can apply.`);continue;}
    /* one pass: this amendment's instructions and those of floor amendments that amend it */
    const group=[{d,i}]; for(let j=k+1;j<ordered.length;j++) if(ordered[j].i.kind==='floor'&&ordered[j].i.target===i.id){group.push(ordered.splice(j,1)[0]);j--;}
    if(i.target&&curId&&i.target!==curId&&!/^LB\d+$/.test(i.target)) mismatch.push({id:i.id,target:i.target,cur:curId});
    const ops=group.flatMap(g=>g.i.ops), un=group.flatMap(g=>g.i.unsupported.map(t=>({id:g.i.id,text:t})));
    const r=applyOps(cur,ops); cur=r.model;
    steps.push({id:group.map(g=>g.i.id).join(' + '),desc:r.applied});
    r.failed.forEach(f=>failed.push({id:i.id,...f})); un.forEach(u=>unsupported.push(u)); r.notes.forEach(n=>{if(!notes.includes(n))notes.push(n);});
  }
  return {model:cur,steps,warns,failed,unsupported,mismatch,notes,changed:cur!==base};
}

/* ---------- what to compare ----------
   O: the model in the Original slot; Ns: the models in the Revised slot (one or several).
   One bill or amendment against another is compared as two drafts. Otherwise the Revised files are amendments and are applied, in the
   order they amend each other, to the Original; the result is compared with the Original.
   Returns {mode,old,new,notes,warns,block}. */
const modelId=m=>(m.running&&m.running[0])||'';
const modelOf=m=>(m.docType==='amendment'||m.docType==='floor')?(m.running&&m.running[1])||'':modelId(m);
const clip=(t,n)=>t.length>n?t.slice(0,n-1)+'\u2026':t;
function planCompare(O,Ns){
  const plan={mode:'drafts',old:O,new:Ns[0],notes:[],warns:[],block:null};
  const kinds=Ns.map(m=>amendInfo(m).kind);
  if(Ns.length===1&&(kinds[0]==='draft'||kinds[0]==='replace'||modelId(Ns[0])===modelId(O))) return plan;
  plan.mode='stack';
  const st=applyStack(O,Ns.map(m=>({model:m,name:modelId(m)})));
  if(st.mismatch.length){
    const x=st.mismatch[0]; plan.block=`${x.id} amends ${x.target}, but the text it would be applied to here is ${x.cur||'the Original'}. Add ${x.target} (and any amendment between them) too: put the text being amended in Original and the amendments in Revised.`;
    return plan;
  }
  if(!st.changed){
    const why=[...st.failed.map(f=>`\u201c${clip(f.text,80)}\u201d (${f.why})`),...st.unsupported.map(u=>`\u201c${clip(u.text,80)}\u201d (not understood)`)];
    plan.block='None of the amendment instructions could be applied to the Original'+(why.length?': '+why.join('; ')+'.':'.')+' Only instructions of the form strike / insert / strike and insert after or before quoted words at a page and line, \u201cStrike section N\u201d and \u201cRenumber the remaining \u2026 accordingly\u201d are applied so far.'; return plan;
  }
  plan.new=st.model;
  plan.notes.push('The Revised side is the Original with these applied, in order: '+st.steps.map(s=>`${s.id} (${s.desc.length===1&&/^replaces/.test(s.desc[0])?'replaces the text':s.desc.length+' instruction'+(s.desc.length===1?'':'s')})`).join('; ')+'. Page and line numbers on the Revised side are rebuilt as if the amendments were adopted; sections are not renumbered.');
  for(const f of st.failed) plan.warns.push(`Not applied: \u201c${clip(f.text,100)}\u201d (${f.why}).`);
  for(const u of st.unsupported){
    const op=/^Correct\s+the\s+operative\s+date\b/i.test(u.text);
    plan.warns.push(op?`Not applied${u.id?' in '+u.id:''}: \u201c${clip(u.text,100)}\u201d (it does not say what the date becomes).`:`Not applied, instruction not understood${u.id?' in '+u.id:''}: \u201c${clip(u.text,100)}\u201d.`);
  }
  for(const n of st.notes) plan.warns.push(n);
  for(const w of st.warns) plan.warns.push(w);
  return plan;
}

/* "Renumber the remaining sections accordingly": the headings Section 1., Sec. 2., ... become 1, 2, 3 ... in order, and a reference to
   "section(s) N ... of this act" follows the section it pointed to. Text outside the numbers keeps its formatting. */
function setRange(p,start,end,txt){
  let pos=0,done=false;
  for(const r of p.runs){const a=pos,b=pos+r.t.length; pos=b; if(b<=start||a>=end)continue;
    const from=Math.max(start,a)-a, to=Math.min(end,b)-a;
    r.t=r.t.slice(0,from)+(done?'':txt)+r.t.slice(to); done=true;}
}
function renumberSections(paras){
  const text=p=>paraText(p).replace(/\u00a0/g,' '), map=new Map(), P=paras.map(p=>({style:p.style,runs:p.runs.map(r=>({...r}))}));
  let n=0; const heads=[];
  P.forEach((p,i)=>{const h=i&&text(p).match(/^(\s*(?:Section|Sec\.)\s*)(\d+)(?=\.)/); if(h){n++; heads.push({p,i,off:h[1].length,len:h[2].length,old:+h[2],nw:n}); if(!map.has(+h[2]))map.set(+h[2],n);}});
  const refRe=/\b(sections?\s+)([\d,\s]+(?:(?:and|to|or|through)\s*\d+[\d,\s]*)*?)(\s+of\s+this\s+act)/gi;
  P.forEach(p=>{
    const t=text(p), edits=[]; let m;
    while((m=refRe.exec(t))){const base=m.index+m[1].length; const re=/\d+/g; let d; while((d=re.exec(m[2]))){const v=map.get(+d[0]); if(v!=null&&v!==+d[0])edits.push({s:base+d.index,e:base+d.index+d[0].length,t:String(v)});}}
    for(const h of heads) if(h.p===p&&h.old!==h.nw) edits.push({s:h.off,e:h.off+h.len,t:String(h.nw)});
    edits.sort((x,y)=>y.s-x.s); for(const e of edits) setRange(p,e.s,e.e,e.t);
  });
  return P;
}
