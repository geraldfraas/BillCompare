/* ---------- compare: two drafts -> aligned sections with word-level changes ----------
   Pipeline:  model -> sections (docSections)  ->  match sections by content (matchSections)
              -> renumber map -> word diff inside each matched pair (compareDocs).
   What counts as text: struck-through words are deleted text, so they are left out of the comparison
   (they stay visible in the view, struck). Underline, bold and red are ignored: only the words matter.
   A trailing , ; : . is its own token. A paragraph break is a token too (PIL), so a split or a merge
   shows up as one small marker and does not turn every word around it into a difference. */
const PIL='¶';
const HEAD=/^(?:Section|Sec\.)\s*(\d+)\.(?:[a-z]\.)?/;          /* "Section 1."  "Sec. 12."  "Sec.5.a." */
const isPunct=t=>/^[,;:.]+$/.test(t);

/* global line -> {page,line}, from the real pagination of the model (so a short page 1 is respected) */
function pageLineTable(m){
  const t=[]; for(const pg of layout(m)) for(const L of pg.lines) t.push({page:pg.n,line:L.num});
  return i=>t[Math.min(Math.max(i,0),t.length-1)]||{page:1,line:1};
}

/* the words of one paragraph: [{t,s,b,u,line,end,sp}] (same splitting as NERedliner's wordsOf) */
function paraWords(p,ln0){
  const raw=[]; let cur=null, ln=ln0;
  for(const L of wrapPara(p)){
    for(const tk of L.toks){
      if(!cur||tk.gap.length){cur={cells:[],line:ln,end:ln};raw.push(cur);}
      for(const c of tk.cells)cur.cells.push(c);
      cur.end=ln;
    }
    ln++;
  }
  return {raw,lines:ln-ln0};
}
const mkTok=(cells,line,end,sp)=>({t:cells.map(c=>c.c).join(''),s:cells.length>0&&cells.every(c=>c.s),b:cells.every(c=>c.b),u:cells.every(c=>c.u),line,end,sp});
function splitPunct(raw){
  const W=[];
  for(const r of raw){
    const t=r.cells.map(c=>c.c).join(''), k=((t.match(/^.*[A-Za-z0-9]([,;:.]+)$/)||[])[1]||'').length;
    if(k&&k<t.length){W.push(mkTok(r.cells.slice(0,t.length-k),r.line,r.end,true));W.push(mkTok(r.cells.slice(t.length-k),r.end,r.end,false));}
    else W.push(mkTok(r.cells,r.line,r.end,true));
  }
  return W;
}

/* Split a model into sections. Section 0 is everything before "Section 1." (the cover summary of a bill, or the whole text
   of an amendment). Each section: {label,num,toks,eff,first,last}; toks are every displayed token (with paragraph-break
   tokens), eff the indices of the tokens that take part in the comparison. */
/* A replacement amendment starts "1. Strike the original sections and insert the following new sections:" (or "Strike all after the
   enacting clause and insert the following:"). Everything after that instruction is the new text of the bill, so it can be compared
   with the bill as two drafts. Returns {instr,other} (the instruction paragraph and the count of other numbered instructions) or null. */
const REPL=/^\s*\d+\.\s*Strike\s+(?:the\s+original\s+sections?|all\s+after\s+the\s+enacting\s+clause|everything\s+after\s+the\s+enacting\s+clause)\b[^]*?insert\s+the\s+following/i;
const INSTR=/^\s*\d+\.\s+(?:Strike|Insert|On page|Renumber|Correct|Amend|Add|Delete)\b/i;
function replacementInfo(m){
  if(m.docType!=='amendment'||!m.paras.length) return null;
  const t=p=>p.runs.map(r=>r.t).join('');
  if(!REPL.test(t(m.paras[0]))) return null;
  return {instr:t(m.paras[0]).replace(/\s+/g,' ').trim(),other:m.paras.slice(1).filter(p=>INSTR.test(t(p))).length};
}
function docSections(m,opts){
  opts=opts||{};
  const PL=pageLineTable(m), secs=[]; let ln=0, sec=null;
  const open=(label,num,kind)=>{sec={label,num,kind,toks:[],eff:[],para:-1,paras:0};secs.push(sec);};
  open(m.docType==='bill'?'Summary':m.docType==='amendment'?'Amendment text':'Text',null,'pre');
  m.paras.forEach((p,pi)=>{
    if(opts.skipFirst&&pi===0){ln+=paraWords(p,ln).lines;return;}              /* the instruction line is not text of the bill */
    const text=p.runs.map(r=>r.t).join('').replace(/ /g,' ').trim(), hm=text.match(HEAD);
    const {raw,lines}=paraWords(p,ln); let W;
    if(hm){
      const want=hm[0].replace(/\s+/g,'').length; let k=0,got=0;
      while(k<raw.length&&got<want){got+=raw[k].cells.map(c=>c.c).join('').replace(/\s+/g,'').length;k++;}
      const head=raw.slice(0,k), label=head.map(r=>r.cells.map(c=>c.c).join('')).join(' ');
      open(label,+hm[1],'sec');
      const ht={t:label,s:false,b:true,u:false,line:head[0].line,end:head[k-1].end,sp:false,head:true,cmp:'#'};
      W=[ht,...splitPunct(raw.slice(k))];
    }else W=splitPunct(raw);
    ln+=lines;
    const any=W.some(w=>!w.s);
    if(any&&sec.eff.length&&!hm){
      sec.toks.push({t:PIL,s:false,brk:true,line:W[0].line,end:W[0].line,sp:false,para:sec.paras});
      sec.eff.push(sec.toks.length-1);
    }
    W.forEach((w,i)=>{w.para=sec.paras;if(i===0)w.sp=false;if(w.cmp===undefined)w.cmp=w.t;sec.toks.push(w);if(!w.s)sec.eff.push(sec.toks.length-1);});
    sec.paras++;
  });
  for(const s of secs){
    const real=s.toks.filter(t=>!t.brk);
    s.firstLoc=real.length?PL(real[0].line):null; s.lastLoc=real.length?PL(real[real.length-1].end):null;
    s.pl=PL;
    s.cmpOf=i=>s.toks[i].cmp;
  }
  /* cover page items (title, "Introduced by ...") have no numbered lines: compared as one more section */
  if(m.front&&m.front.length&&!opts.replace){
    const cov={label:'Cover page',num:null,kind:'cover',toks:[],eff:[],paras:0,firstLoc:null,lastLoc:null,pl:PL,cmpOf:null};
    m.front.forEach(f=>{
      f.t.split(/\s+/).filter(Boolean).forEach((w,i)=>{
        const raw=[{cells:[...w].map(c=>({c,b:!!f.bold,u:false,s:false,r:false})),line:-1,end:-1}];
        splitPunct(raw).forEach((t,k)=>{if(k===0)t.sp=i>0;t.para=cov.paras;t.cmp=t.t;t.line=-1;t.end=-1;cov.toks.push(t);cov.eff.push(cov.toks.length-1);});
      });
      cov.paras++;
    });
    secs.unshift(cov);
  }
  if(opts.replace){          /* the bill's cover and summary are not replaced, so they are not compared; text before Section 1 in the amendment is kept */
    const pre=secs[0];
    if(m.docType==='bill'||!pre.eff.length) secs.shift(); else{pre.kind='sec';pre.label='Text before Section 1';}
  }
  return secs;
}

/* ---------- section matching ---------- */
function bagOf(sec){
  const b=new Map(); let n=0;
  for(const i of sec.eff){const t=sec.toks[i]; if(t.brk||t.head||isPunct(t.t))continue; const k=t.t.toLowerCase(); b.set(k,(b.get(k)||0)+1); n++;}
  return {b,n};
}
function dice(A,B){
  if(!A.n&&!B.n) return 1; if(!A.n||!B.n) return 0;
  const [S,L]=A.b.size<B.b.size?[A.b,B.b]:[B.b,A.b]; let c=0;
  for(const [k,v] of S){const w=L.get(k); if(w)c+=Math.min(v,w);}
  return 2*c/(A.n+B.n);
}
/* Align the sections of old (O) and new (N) by content, not by position.
   Returns pairs [{i,j,kind,sim}] kind: 'same' (in order), 'replaced' (the one leftover on each side between two anchors),
   'moved' (same text, different place). Unpaired indices are removed (old) or added (new). */
function matchSections(O,N){
  const bo=O.map(bagOf), bn=N.map(bagOf), n=O.length, m=N.length, T=0.3;
  const sim=(i,j)=>sim.c[i*m+j]??(sim.c[i*m+j]=dice(bo[i],bn[j]));
  sim.c=new Array(n*m);
  const w=(i,j)=>{
    if(O[i].kind==='cover'||N[j].kind==='cover') return O[i].kind===N[j].kind?1e6:-1;
    if(O[i].kind==='pre'||N[j].kind==='pre') return O[i].kind===N[j].kind?1e6:-1;     /* summary pairs with summary, always */
    const s=sim(i,j); return s>=T?s+(O[i].num!=null&&O[i].num===N[j].num?0.05:0):-1;
  };
  const dp=Array.from({length:n+1},()=>new Float64Array(m+1));
  for(let i=1;i<=n;i++)for(let j=1;j<=m;j++){
    let b=Math.max(dp[i-1][j],dp[i][j-1]); const x=w(i-1,j-1); if(x>=0)b=Math.max(b,dp[i-1][j-1]+x);
    dp[i][j]=b;
  }
  const pairs=[], po=new Int32Array(n).fill(-1), pn=new Int32Array(m).fill(-1);
  for(let i=n,j=m;i>0&&j>0;){
    const x=w(i-1,j-1);
    if(x>=0&&dp[i][j]===dp[i-1][j-1]+x){pairs.push({i:i-1,j:j-1,kind:'same',sim:sim(i-1,j-1)});po[i-1]=j-1;pn[j-1]=i-1;i--;j--;}
    else if(dp[i][j]===dp[i-1][j])i--; else j--;
  }
  pairs.reverse();
  /* leftovers whose text appears elsewhere: moved */
  const cand=[]; for(let i=0;i<n;i++)if(po[i]<0&&O[i].kind==='sec')for(let j=0;j<m;j++)if(pn[j]<0&&N[j].kind==='sec'){const s=sim(i,j);if(s>=0.6)cand.push({i,j,s});}
  cand.sort((a,b)=>b.s-a.s);
  for(const c of cand)if(po[c.i]<0&&pn[c.j]<0){po[c.i]=c.j;pn[c.j]=c.i;pairs.push({i:c.i,j:c.j,kind:'moved',sim:c.s});}
  /* one leftover on each side between the same two anchors: a section that was rewritten */
  const anchors=pairs.filter(p=>p.kind==='same'); let ai=-1,aj=-1;
  for(let k=0;k<=anchors.length;k++){
    const ei=k<anchors.length?anchors[k].i:n, ej=k<anchors.length?anchors[k].j:m;
    const lo=[],ln=[]; for(let i=ai+1;i<ei;i++)if(po[i]<0)lo.push(i); for(let j=aj+1;j<ej;j++)if(pn[j]<0)ln.push(j);
    if(lo.length===1&&ln.length===1){const s=sim(lo[0],ln[0]); if(s>=0.15||O[lo[0]].num===N[ln[0]].num){po[lo[0]]=ln[0];pn[ln[0]]=lo[0];pairs.push({i:lo[0],j:ln[0],kind:'replaced',sim:s});}}
    if(k<anchors.length){ai=anchors[k].i;aj=anchors[k].j;}
  }
  return {pairs,po,pn};
}

/* Internal cross references ("Sections 1 to 6 of this act") follow the renumbering: an old number is read as the new number
   of the section it was matched to. Only references that end in "of this act" are touched; statute numbers never are. */
function applyRefMap(sec,map){
  const E=sec.eff, T=i=>sec.toks[E[i]];
  for(let a=0;a<E.length;a++){
    if(!/^sections?$/i.test(T(a).t)) continue;
    const ints=[]; let b=a+1;
    while(b<E.length&&(/^\d+$/.test(T(b).t)||/^(to|and|or|through)$/i.test(T(b).t)||T(b).t===',')){if(/^\d+$/.test(T(b).t))ints.push(T(b));b++;}
    if(!ints.length) continue;
    const nx=[0,1,2].map(k=>b+k<E.length?T(b+k).t.toLowerCase():'');
    if(nx[0]==='of'&&nx[1]==='this'&&nx[2]==='act') for(const t of ints){const v=map.get(+t.t); if(v!=null)t.cmp=String(v);}
    a=b-1;
  }
}

/* ---------- compare ---------- */
function compareDocs(mo,mn){
  const ro=replacementInfo(mo), rn=replacementInfo(mn), replace=!!(ro||rn), notes=[];
  if(replace){const r=rn||ro, a=rn?mn:mo, b=rn?mo:mn; notes.push(`${docIdOf(a)} replaces the text of ${b.docType==='bill'?docIdOf(b):'the bill'} (\u201c${r.instr.replace(/^\d+\.\s*/,'').replace(/:\s*$/,'')}\u201d). The comparison starts at Section 1; the bill\u2019s cover and summary are not compared.`);}
  const O=docSections(mo,{replace,skipFirst:!!ro}), N=docSections(mn,{replace,skipFirst:!!rn}), M=matchSections(O,N);
  const numMap=new Map(); for(const p of M.pairs) if(O[p.i].num!=null&&N[p.j].num!=null) numMap.set(O[p.i].num,N[p.j].num);
  for(const s of O) applyRefMap(s,numMap);
  const byNew=new Map(M.pairs.map(p=>[p.j,p]));
  const rows=[], hunks=[]; let hid=0;
  const loc=(sec,idx)=>{const t=sec.toks[idx]; if(!t||t.line<0)return null; const p=sec.pl(t.line); return `Page ${p.page}, Line ${p.line}`;};
  const diffPair=(so,sn,row)=>{
    const A=so.eff.map(i=>so.toks[i].cmp), B=sn.eff.map(i=>sn.toks[i].cmp), map=matchWords(A,B), inB=new Uint8Array(B.length);
    for(const j of map) if(j>=0)inB[j]=1;
    let h=null,i=0,j=0,lastO=-1,lastN=-1;
    const cur=()=>h||(h={del:[],ins:[],afterO:lastO,afterN:lastN});
    const flush=()=>{
      if(!h)return;
      const d=h.del.map(k=>so.eff[k]), a=h.ins.map(k=>sn.eff[k]), id=hid++;
      for(const k of d){so.toks[k].st='del';so.toks[k].h=id;} for(const k of a){sn.toks[k].st='ins';sn.toks[k].h=id;}
      const onlyBrk=[...d.map(k=>so.toks[k]),...a.map(k=>sn.toks[k])].every(t=>t.brk);
      const kind=onlyBrk?(a.length?'split':'join'):d.length&&a.length?'replace':a.length?'insert':'delete';
      const text=(ix,sec)=>ix.filter(k=>!sec.toks[k].brk).map((k,n)=>(n&&sec.toks[k].sp?' ':'')+sec.toks[k].t).join('');
      const oldAt=d.length?loc(so,d[0]):(h.afterO>=0?'after '+loc(so,so.eff[h.afterO]):null);
      const newAt=a.length?loc(sn,a[0]):(h.afterN>=0?'after '+loc(sn,sn.eff[h.afterN]):null);
      /* a pure insert leaves a gap in the old text, a pure delete a gap in the new text: remember where, so the view can mark it */
      const gap=(sec,ix)=>{const t=ix>=0?sec.toks[sec.eff[ix]]:null; if(t)(t.gaps||(t.gaps=[])).push(id); else (sec.gapsStart||(sec.gapsStart=[])).push(id);};
      if(!d.length)gap(so,h.afterO); if(!a.length)gap(sn,h.afterN);
      hunks.push({id,row:row.n,kind,oldAt,newAt,del:text(d,so),ins:text(a,sn)});
      row.hunks.push(id); h=null;
    };
    while(i<A.length||j<B.length){
      if(i<A.length&&map[i]<0){cur().del.push(i);i++;}
      else if(j<B.length&&!inB[j]){cur().ins.push(j);j++;}
      else{flush();lastO=i;lastN=j;i++;j++;}
    }
    flush();
  };
  const mkRow=(kind,so,sn,extra)=>{const r={n:rows.length,kind,old:so||null,new:sn||null,hunks:[],...extra};rows.push(r);return r;};
  const done=new Set(); let oi=0;
  const emitOld=upto=>{                                  /* old sections with no partner, in old order, up to old index upto */
    for(;oi<upto;oi++){
      if(M.po[oi]<0) mkRow('removed',O[oi],null);
      else if(M.pairs.find(p=>p.i===oi&&p.kind==='moved')){const p=M.pairs.find(q=>q.i===oi&&q.kind==='moved'); mkRow('stub',O[oi],null,{to:N[p.j]});}
    }
  };
  N.forEach((sn,j)=>{
    const p=byNew.get(j);
    if(!p){mkRow('added',null,sn);return;}
    if(p.kind!=='moved') emitOld(p.i);
    const so=O[p.i], row=mkRow(p.kind==='moved'?'moved':'pair',so,sn,{sim:p.sim});
    row.renum=so.num!=null&&sn.num!=null&&so.num!==sn.num;
    row.replaced=p.kind==='replaced';
    diffPair(so,sn,row);
    if(p.kind!=='moved') oi=Math.max(oi,p.i+1);
  });
  emitOld(O.length);
  /* sections with the same words but a different place or number are changes in their own right */
  for(const r of rows){
    r.changed=r.kind==='added'||r.kind==='removed'||r.kind==='moved'||r.kind==='stub'||r.hunks.length>0||!!r.renum;
  }
  const count=k=>hunks.filter(h=>h.kind===k).length;
  const stats={replace:count('replace'),insert:count('insert'),delete:count('delete'),split:count('split'),join:count('join'),
    added:rows.filter(r=>r.kind==='added').length,removed:rows.filter(r=>r.kind==='removed').length,
    moved:rows.filter(r=>r.kind==='moved').length,renumbered:rows.filter(r=>r.renum).length,
    unchanged:rows.filter(r=>!r.changed).length};
  stats.total=stats.replace+stats.insert+stats.delete+stats.split+stats.join+stats.added+stats.removed+stats.moved;
  return {rows,hunks,stats,notes,replace,extra:Math.max(ro?ro.other:0,rn?rn.other:0)};
}

const docIdOf=m=>m.docType==='amendment'?((m.running[0]||'The amendment')):(m.running[0]||'The bill');

/* ---------- an amendment to a replacement amendment ("1. Strike section 1.") ----------
   The parent is a replacement amendment (AM701 to LB89); the child amends it (AM1024, "Amendments to Standing Committee amendments, AM701").
   Supported instructions: "Strike section N." / "Strike sections N and M." / "Strike sections N to M." Anything else is listed as not applied. */
const secNums=txt=>{
  const out=[]; for(const part of txt.replace(/\band\b/gi,',').split(',')){
    const r=part.trim().match(/^(\d+)(?:\s*to\s*(\d+))?$/i); if(!r) return null;
    for(let n=+r[1];n<=+(r[2]||r[1]);n++) out.push(n);
  } return out;
};
function childOf(child,parent){                 /* does `child` amend `parent`? */
  if(child.docType!=='amendment'||!replacementInfo(parent)||replacementInfo(child)) return false;
  const ft=child.front.map(f=>f.t).join(' '), mm=ft.match(/Amendments to [^()]*amendments?,?\s*(AM\d+)|\(Amendments to[^)]*?(AM\d+)\)/i);
  const target=mm&&(mm[1]||mm[2]); return !!target&&target.toUpperCase()===(parent.running[0]||'').toUpperCase()&&(child.running[1]||'')===(parent.running[1]||'');
}
function amendedModel(parent,child){
  const txt=p=>p.runs.map(r=>r.t).join('').replace(/\u00a0/g,' ').replace(/\s+/g,' ').trim();
  const strike=new Set(), applied=[], unsupported=[];
  for(const p of child.paras){
    const t=txt(p), m=t.match(/^\d+\.\s*Strike\s+sections?\s+([\d,\s]+(?:(?:and|to)\s*\d+[\d,\s]*)*)\.?$/i), ns=m&&secNums(m[1].replace(/\.$/,''));
    if(ns){ns.forEach(n=>strike.add(n));applied.push(t.replace(/^\d+\.\s*/,''));}
    else if(/^\d+\.\s/.test(t)) unsupported.push(t.replace(/^\d+\.\s*/,''));
  }
  const have=new Set(); let cur=null; const paras=[];
  parent.paras.forEach((p,i)=>{
    const hm=i?txt(p).match(HEAD):null; if(hm)cur=+hm[1];
    if(i&&hm)have.add(+hm[1]);
    if(i&&cur!=null&&strike.has(cur)) return; paras.push(p);
  });
  const missing=[...strike].filter(n=>!have.has(n));
  return {model:{...parent,paras},applied,unsupported,missing,struck:[...strike].filter(n=>have.has(n))};
}
