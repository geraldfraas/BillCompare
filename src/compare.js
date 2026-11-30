/* Two drafts -> provision identities -> corresponding sections -> word differences.
   PDF extraction/layout are unchanged. Matching normalization NEVER changes diff text. */
const PIL='¶';
const HEAD=/^(?:Section|Sec\.)\s*(\d+)\.(?:[a-z]\.)?/;
const isPunct=t=>/^[,;:.]+$/.test(t);
function pageLineTable(m){
  const t=[];for(const pg of layout(m))for(const L of pg.lines)t.push({page:pg.n,line:L.num});
  return i=>t[Math.min(Math.max(i,0),t.length-1)]||{page:1,line:1};
}
function paraWords(p,ln0){
  const raw=[];let cur=null,ln=ln0;
  for(const L of wrapPara(p)){
    for(const tk of L.toks){if(!cur||tk.gap.length){cur={cells:[],line:ln,end:ln};raw.push(cur);}for(const c of tk.cells)cur.cells.push(c);cur.end=ln;}
    ln++;
  }
  return {raw,lines:ln-ln0};
}
const mkTok=(cells,line,end,sp)=>({t:cells.map(c=>c.c).join(''),s:cells.length>0&&cells.every(c=>c.s),b:cells.every(c=>c.b),u:cells.every(c=>c.u),line,end,sp});
function splitPunct(raw){
  const W=[];
  for(const r of raw){
    const t=r.cells.map(c=>c.c).join(''),k=((t.match(/^.*[A-Za-z0-9]([,;:.]+)$/)||[])[1]||'').length;
    if(k&&k<t.length){W.push(mkTok(r.cells.slice(0,t.length-k),r.line,r.end,true));W.push(mkTok(r.cells.slice(t.length-k),r.end,r.end,false));}
    else W.push(mkTok(r.cells,r.line,r.end,true));
  }
  return W;
}
const REPL=/^\s*\d+\.\s*Strike\s+(?:the\s+original\s+sections?|all\s+after\s+the\s+enacting\s+clause|everything\s+after\s+the\s+enacting\s+clause)\b[^]*?insert\s+the\s+following/i;
const INSTR=/^\s*\d+\.\s+(?:Strike|Insert|On page|Renumber|Correct|Amend|Add|Delete)\b/i;
function replacementInfo(m){
  if(m.docType!=='amendment'||!m.paras.length)return null;
  const t=p=>p.runs.map(r=>r.t).join('');
  if(!REPL.test(t(m.paras[0])))return null;
  return {instr:t(m.paras[0]).replace(/\s+/g,' ').trim(),other:m.paras.slice(1).filter(p=>INSTR.test(t(p))).length};
}
function docSections(m,opts){
  opts=opts||{};
  const PL=pageLineTable(m),secs=[];let ln=0,sec=null;
  const open=(label,num,kind)=>{sec={label,num,kind,toks:[],eff:[],paras:0};secs.push(sec);};
  open(m.docType==='bill'?'Summary':m.docType==='amendment'?'Amendment text':'Text',null,'pre');
  m.paras.forEach((p,pi)=>{
    if(opts.skipFirst&&pi===0){ln+=paraWords(p,ln).lines;return;}
    if(opts.skipStd&&sec.kind==='pre'&&/^\s*(A BILL FOR AN ACT\b|AN ACT\b|Be it enacted\b)/i.test(p.runs.map(r=>r.t).join(''))){ln+=paraWords(p,ln).lines;return;}
    const text=p.runs.map(r=>r.t).join('').replace(/ /g,' ').trim(),hm=text.match(HEAD);
    const {raw,lines}=paraWords(p,ln);let W;
    if(hm){
      const want=hm[0].replace(/\s+/g,'').length;let k=0,got=0;
      while(k<raw.length&&got<want){got+=raw[k].cells.map(c=>c.c).join('').replace(/\s+/g,'').length;k++;}
      const head=raw.slice(0,k),label=head.map(r=>r.cells.map(c=>c.c).join('')).join(' ');
      open(label,+hm[1],'sec');
      W=[{t:label,s:false,b:true,u:false,line:head[0].line,end:head[k-1].end,sp:false,head:true,cmp:'#'},...splitPunct(raw.slice(k))];
    }else W=splitPunct(raw);
    ln+=lines;
    if(W.some(w=>!w.s)&&sec.eff.length&&!hm){sec.toks.push({t:PIL,s:false,brk:true,line:W[0].line,end:W[0].line,sp:false,para:sec.paras});sec.eff.push(sec.toks.length-1);}
    W.forEach((w,i)=>{w.para=sec.paras;if(i===0)w.sp=false;if(w.cmp===undefined)w.cmp=w.t;sec.toks.push(w);if(!w.s)sec.eff.push(sec.toks.length-1);});
    sec.paras++;
  });
  for(const s of secs){const real=s.toks.filter(t=>!t.brk);s.firstLoc=real.length?PL(real[0].line):null;s.lastLoc=real.length?PL(real[real.length-1].end):null;s.pl=PL;}
  if(m.front&&m.front.length&&!opts.replace&&!opts.skipStd){
    const cov={label:'Cover page',num:null,kind:'cover',toks:[],eff:[],paras:0,firstLoc:null,lastLoc:null,pl:PL};
    m.front.forEach(f=>{
      f.t.split(/\s+/).filter(Boolean).forEach((w,i)=>{
        const raw=[{cells:[...w].map(c=>({c,b:!!f.bold,u:false,s:false,r:false})),line:-1,end:-1}];
        splitPunct(raw).forEach((t,k)=>{if(k===0)t.sp=i>0;t.para=cov.paras;t.cmp=t.t;t.line=-1;t.end=-1;cov.toks.push(t);cov.eff.push(cov.toks.length-1);});
      });cov.paras++;
    });secs.unshift(cov);
  }
  if(opts.replace||opts.skipStd){const pre=secs[0];if(m.docType==='bill'||!pre.eff.length)secs.shift();else{pre.kind='sec';pre.label='Text before Section 1';}}
  for(const s of secs)s.provision=provisionInfo(s);
  return secs;
}
function provisionText(sec){
  return sec.eff.map(i=>sec.toks[i]).filter(t=>!t.head&&!t.s).map(t=>t.brk?' ':((t.sp?' ':'')+t.t)).join('').replace(/\s+/g,' ').trim();
}
function provisionInfo(sec){
  const text=provisionText(sec);let type=sec.kind,statute=null,body=text;
  if(sec.kind==='sec'){
    type='new';
    const m=text.match(/^Section\s+(\d+-\d[\d,]*(?:\.\d+)?)\s*,\s*(?:Reissue Revised Statutes of Nebraska|Revised Statutes(?: Cumulative)? Supplement,\s*\d{4})\s*,\s*is amended to read\s*:/i);
    if(m){type='statute';statute=m[1];body=text.slice(m[0].length).trim();}
    else if(/^The following sections? (?:is|are) outright repealed\b/i.test(text))type='outright-repeal';
    else if(/^Original sections?\b/i.test(text)&&/\b(?:is|are) repealed\s*\./i.test(text))type='original-repeal';
    else if(/^Since an emergency exists\b/i.test(text))type='emergency';
    else if(/^(?:Sections?\b[^.]*\bof this act|This act)\s+(?:shall\s+)?becomes? operative\b/i.test(text))type='operative';
    else if(/^Section\s+\d+-/i.test(text))type='unknown-statute';
  }
  return {type,statute,text,body,normalized:body.toLowerCase().replace(/\s+/g,' ').trim()};
}
function matchSections(O,N){
  const A=O.map(s=>s.provision=provisionInfo(s)),B=N.map(s=>s.provision=provisionInfo(s));
  const n=O.length,m=N.length,pairs=[],po=new Int32Array(n).fill(-1),pn=new Int32Array(m).fill(-1);
  const compatible=(i,j)=>A[i].type===B[j].type&&(A[i].type!=='unknown-statute'||A[i].text===B[j].text)&&(A[i].type!=='statute'||A[i].statute===B[j].statute);
  const add=(i,j,reason,sim,reliable)=>{po[i]=j;pn[j]=i;pairs.push({i,j,kind:'same',sim,reason,reliable});};
  const unique=(x,y,reason)=>{
    const group=keys=>{const g=new Map();keys.forEach((k,i)=>{if(k!=null){if(!g.has(k))g.set(k,[]);g.get(k).push(i);}});return g;};
    const a=group(x),b=group(y);
    for(const [key,is]of a){const js=b.get(key);if(is.length===1&&js&&js.length===1){const i=is[0],j=js[0];if(po[i]<0&&pn[j]<0&&compatible(i,j))add(i,j,reason,1,true);}}
  };
  unique(A.map(a=>a.type==='statute'?a.statute:null),B.map(b=>b.type==='statute'?b.statute:null),'statute');
  for(const type of ['pre','cover']){
    const is=A.flatMap((a,i)=>a.type===type?[i]:[]),js=B.flatMap((b,j)=>b.type===type?[j]:[]);
    if(is.length===1&&js.length===1)add(is[0],js[0],'document-part',1,false);
  }
  const key=a=>a.normalized?a.type+'|'+(a.statute||'')+'|'+a.normalized:null;
  unique(A.map(key),B.map(key),'exact');
  // Identical copies align only at equal multiplicity; they cannot establish reference identity.
  const copies=new Map();
  A.forEach((a,i)=>{if(po[i]<0&&key(a)){if(!copies.has(key(a)))copies.set(key(a),[]);copies.get(key(a)).push(i);}});
  for(const [k,is]of copies){const js=B.flatMap((b,j)=>pn[j]<0&&key(b)===k?[j]:[]);if(is.length>1&&is.length===js.length)is.forEach((i,q)=>{if(compatible(i,js[q]))add(i,js[q],'identical-copy',1,false);});}
  for(const type of ['operative','emergency']){
    const is=A.flatMap((a,i)=>a.type===type&&po[i]<0?[i]:[]),js=B.flatMap((b,j)=>b.type===type&&pn[j]<0?[j]:[]);
    if(is.length===1&&js.length===1)add(is[0],js[0],'document-role',1,false);
  }
  // Rare words and ordered phrases outweigh recurring vocabulary. Bill numbers never score.
  const features=a=>{
    const words=a.normalized.match(/[a-z0-9]+(?:[-,.][a-z0-9]+)*/g)||[],f=new Map(),put=(k,w)=>f.set(k,(f.get(k)||0)+w);
    for(const w of words)put('w:'+w,1);for(let i=1;i<words.length;i++)put('p:'+words[i-1]+' '+words[i],2);return f;
  };
  const FA=A.map(features),FB=B.map(features),df=new Map(),total=n+m;
  for(const f of [...FA,...FB])for(const k of f.keys())df.set(k,(df.get(k)||0)+1);
  const weight=k=>1+Math.log((total+1)/((df.get(k)||0)+1));
  const size=f=>{let z=0;for(const [k,v]of f)z+=v*weight(k);return z;};
  const sa=FA.map(size),sb=FB.map(size);
  const score=(i,j)=>{let z=0;for(const [k,v]of FA[i])z+=Math.min(v,FB[j].get(k)||0)*weight(k);return sa[i]+sb[j]?2*z/(sa[i]+sb[j]):0;};
  const edges=[];for(let i=0;i<n;i++)if(po[i]<0)for(let j=0;j<m;j++)if(pn[j]<0&&compatible(i,j))edges.push({i,j,s:score(i,j)});
  const bestO=Array.from({length:n},()=>[]),bestN=Array.from({length:m},()=>[]);
  for(const e of edges){bestO[e.i].push(e);bestN[e.j].push(e);}
  for(const es of [...bestO,...bestN])es.sort((a,b)=>b.s-a.s||a.i-b.i||a.j-b.j);
  // Mutual best with a margin on BOTH sides. Rejected leftovers are not reassigned.
  for(const e of edges){
    if(bestO[e.i][0]!==e||bestN[e.j][0]!==e)continue;
    if(e.s<(A[e.i].type==='statute'?0.82:0.72)||e.s-(bestO[e.i][1]?.s||0)<0.10||e.s-(bestN[e.j][1]?.s||0)<0.10)continue;
    add(e.i,e.j,'text',e.s,e.s>=0.95);
  }
  // Classify moves AFTER identity matching using a longest increasing subsequence.
  pairs.sort((a,b)=>a.i-b.i);const len=pairs.map(()=>1),prev=pairs.map(()=>-1);let end=-1;
  for(let k=0;k<pairs.length;k++){for(let q=0;q<k;q++)if(pairs[q].j<pairs[k].j&&len[q]+1>len[k]){len[k]=len[q]+1;prev[k]=q;}if(end<0||len[k]>len[end])end=k;}
  const spine=new Set();for(let k=end;k>=0;k=prev[k])spine.add(k);pairs.forEach((p,k)=>{if(!spine.has(k))p.kind='moved';});
  return {pairs,po,pn};
}
function reliableRefMap(O,N,M){
  const oc=new Map(),nc=new Map(),map=new Map();
  for(const s of O)if(s.num!=null)oc.set(s.num,(oc.get(s.num)||0)+1);
  for(const s of N)if(s.num!=null)nc.set(s.num,(nc.get(s.num)||0)+1);
  for(const p of M.pairs){const a=O[p.i],b=N[p.j];if(p.reliable&&a.num!=null&&b.num!=null&&oc.get(a.num)===1&&nc.get(b.num)===1)map.set(a.num,b.num);}
  return map;
}
function applyRefMap(sec,map){
  const E=sec.eff,T=i=>sec.toks[E[i]];
  for(let a=0;a<E.length;a++){
    if(!/^sections?$/i.test(T(a).t))continue;
    let b=a+1;const parts=[];
    while(b<E.length&&(/^\d+$/.test(T(b).t)||/^(to|and|or|through)$/i.test(T(b).t)||T(b).t===',')){parts.push(T(b));b++;}
    const next=[0,1,2].map(k=>b+k<E.length?T(b+k).t.toLowerCase():'');
    if(!parts.length||next.join(' ')!=='of this act')continue;
    let valid=true,expectNumber=true;const edits=[];
    for(let k=0;k<parts.length;k++){
      const t=parts[k],s=t.t;
      if(/^\d+$/.test(s)){
        if(!expectNumber||!map.has(+s)){valid=false;break;}edits.push([t,String(map.get(+s))]);expectNumber=false;
      }else if(/^(to|through)$/i.test(s)){
        const left=parts[k-1],right=parts[k+1];
        if(expectNumber||(k>=2&&/^(to|through)$/i.test(parts[k-2].t))||!right||!/^\d+$/.test(right.t)){valid=false;break;}
        const lo=+left.t,hi=+right.t,base=map.get(lo);
        if(hi<lo||hi-lo>10000){valid=false;break;}
        for(let v=lo;v<=hi;v++)if(!map.has(v)||map.get(v)!==base+v-lo){valid=false;break;}
        if(!valid)break;expectNumber=true;
      }else if(s===','||/^(and|or)$/i.test(s)){
        if(expectNumber){if(s!==','&&k>0&&parts[k-1].t===',')continue;valid=false;break;}expectNumber=true;
      }else{valid=false;break;}
    }
    if(valid&&!expectNumber)for(const [t,value]of edits)t.cmp=value;
    a=b-1;
  }
}
/* A passage that was deleted in one place and inserted, word for word, in another is a move, not a delete and an insert. Only a pure
   delete and a pure insert with the same words (at least MOVE_MIN of them, so a repeated phrase is not taken for one) are paired; a
   passage that was moved and also edited still shows as a delete and an insert. The two ends may be in the same section or in different
   sections. Each hunk keeps its own id; they point at each other through `pair`. */
const MOVE_MIN=8;
/* Same words in the same order and the same punctuation marks, wherever the marks fall: the word diff may attach a sentence's closing
   period to the text before or after the passage, so ".(2) The department ... receipt" is the same passage as "(2) The department ... receipt.". */
const WORD=/[A-Za-z0-9]+(?:[-'][A-Za-z0-9]+)*/g;
const moveKey=s=>(s.toLowerCase().match(WORD)||[]).join(' ')+'|'+(s.match(/[,;:.]/g)||[]).sort().join('');
const wordsIn=s=>(s.match(WORD)||[]).length;
function pairMoves(hunks,loc){
  const byKey=new Map();                                            /* words of each long pure insert -> the inserts with those words, in order */
  for(const h of hunks) if(h.kind==='insert'&&wordsIn(h.ins)>=MOVE_MIN){const k=moveKey(h.ins); if(!byKey.has(k))byKey.set(k,[]); byKey.get(k).push(h);}
  for(const d of hunks){
    if(d.kind!=='delete'||wordsIn(d.del)<MOVE_MIN)continue;
    const cands=(byKey.get(moveKey(d.del))||[]).filter(h=>h.kind==='insert'),i=cands.find(h=>h.row===d.row)||cands[0];
    if(!i)continue;d.kind='moveout';i.kind='movein';d.pair=i.id;i.pair=d.id;
    for(const k of d._d)d._so.toks[k].st='mov';
    for(const k of i._a)i._sn.toks[k].st='mov';
    slideEdge(d,d._so,d._sn,d._d,'_an',loc);slideEdge(i,i._sn,i._so,i._a,'_ao',loc);
  }
  for(const h of hunks){delete h._d;delete h._a;delete h._so;delete h._sn;delete h._ao;delete h._an;}
}
/* The word diff may start a moved passage with the period that really ends the text before it (and leave the passage's own closing period
   unmarked). While the first marked token is a lone punctuation mark equal to the unmarked token right after the passage, the two are
   interchangeable: slide the passage one token to the right, so the mark, the words and the page and line all describe the passage itself.
   S: the side the passage is on; T: the other side, where the gap marker for it sits after eff index h[gKey]. */
function slideEdge(h,S,T,toks,gKey,loc){
  const text=ix=>ix.filter(k=>!S.toks[k].brk).map((k,n)=>(n&&S.toks[k].sp?' ':'')+S.toks[k].t).join('');
  let t=toks.slice(),slid=false;
  for(;;){
    const first=S.toks[t[0]],pos=S.eff.indexOf(t[t.length-1]),nx=pos>=0?S.eff[pos+1]:null,nt=nx!=null?S.toks[nx]:null,gi=h[gKey],tn=T.eff[gi+1];
    if(!first||!nt||nt.st||first.brk||!isPunct(first.t)||first.t!==nt.t||tn==null)break;
    delete first.st;delete first.h;nt.st='mov';nt.h=h.id;
    const own=gi>=0?T.toks[T.eff[gi]]:null,arr=own?own.gaps:T.gapsStart;
    if(arr&&arr.includes(h.id))arr.splice(arr.indexOf(h.id),1);
    const nt2=T.toks[tn];(nt2.gaps||(nt2.gaps=[])).push(h.id);
    h[gKey]=gi+1;t=t.slice(1).concat(nx);slid=true;
  }
  if(!slid)return;
  const here=loc(S,t[0]),there=h[gKey]>=0?'after '+loc(T,T.eff[h[gKey]]):null;
  if(h.kind==='movein'){h.ins=text(t);h.newAt=here;h.oldAt=there;}else{h.del=text(t);h.oldAt=here;h.newAt=there;}
}
function compareDocs(mo,mn,opts){
  opts=opts||{};const ro=replacementInfo(mo),rn=replacementInfo(mn),replace=!!(ro||rn),notes=[];
  if(replace){const r=rn||ro,a=rn?mn:mo,b=rn?mo:mn;notes.push(`${docIdOf(a)} replaces the text of ${docIdOf(b)} (\u201c${r.instr.replace(/^\d+\.\s*/,'').replace(/:\s*$/,'')}\u201d). The comparison starts at Section 1; the bill\u2019s cover and summary are not compared.`);}
  const O=docSections(mo,{replace,skipFirst:!!ro,skipStd:opts.skipStd}),N=docSections(mn,{replace,skipFirst:!!rn,skipStd:opts.skipStd}),M=matchSections(O,N);
  const numMap=reliableRefMap(O,N,M);for(const s of O)applyRefMap(s,numMap);
  const byNew=new Map(M.pairs.map(p=>[p.j,p])),rows=[],hunks=[];let hid=0;
  const loc=(sec,idx)=>{const t=sec.toks[idx];if(!t||t.line<0)return null;const p=sec.pl(t.line);return `Page ${p.page}, Line ${p.line}`;};
  const diffPair=(so,sn,row)=>{
    const A=so.eff.map(i=>so.toks[i].cmp),B=sn.eff.map(i=>sn.toks[i].cmp),map=matchWords(A,B),inB=new Uint8Array(B.length);for(const j of map)if(j>=0)inB[j]=1;
    let h=null,i=0,j=0,lastO=-1,lastN=-1;const cur=()=>h||(h={del:[],ins:[],afterO:lastO,afterN:lastN});
    const flush=()=>{
      if(!h)return;const d=h.del.map(k=>so.eff[k]),a=h.ins.map(k=>sn.eff[k]),id=hid++;
      for(const k of d){so.toks[k].st='del';so.toks[k].h=id;}for(const k of a){sn.toks[k].st='ins';sn.toks[k].h=id;}
      const onlyBrk=[...d.map(k=>so.toks[k]),...a.map(k=>sn.toks[k])].every(t=>t.brk);
      const kind=onlyBrk?(a.length?'split':'join'):d.length&&a.length?'replace':a.length?'insert':'delete';
      const text=(ix,sec)=>ix.filter(k=>!sec.toks[k].brk).map((k,n)=>(n&&sec.toks[k].sp?' ':'')+sec.toks[k].t).join('');
      const oldAt=d.length?loc(so,d[0]):(h.afterO>=0?'after '+loc(so,so.eff[h.afterO]):null),newAt=a.length?loc(sn,a[0]):(h.afterN>=0?'after '+loc(sn,sn.eff[h.afterN]):null);
      const gap=(sec,ix)=>{const t=ix>=0?sec.toks[sec.eff[ix]]:null;if(t)(t.gaps||(t.gaps=[])).push(id);else(sec.gapsStart||(sec.gapsStart=[])).push(id);};
      if(!d.length)gap(so,h.afterO);if(!a.length)gap(sn,h.afterN);
      hunks.push({id,row:row.n,kind,oldAt,newAt,del:text(d,so),ins:text(a,sn),_d:d,_a:a,_so:so,_sn:sn,_ao:h.afterO,_an:h.afterN});row.hunks.push(id);h=null;
    };
    while(i<A.length||j<B.length){if(i<A.length&&map[i]<0){cur().del.push(i);i++;}else if(j<B.length&&!inB[j]){cur().ins.push(j);j++;}else{flush();lastO=i;lastN=j;i++;j++;}}flush();
  };
  const mkRow=(kind,so,sn,extra)=>{const r={n:rows.length,kind,old:so||null,new:sn||null,hunks:[],...extra};rows.push(r);return r;};let oi=0;
  const emitOld=upto=>{for(;oi<upto;oi++){if(M.po[oi]<0)mkRow('removed',O[oi],null);else{const p=M.pairs.find(p=>p.i===oi&&p.kind==='moved');if(p)mkRow('stub',O[oi],null,{to:N[p.j]});}}};
  N.forEach((sn,j)=>{
    const p=byNew.get(j);if(!p){mkRow('added',null,sn);return;}if(p.kind!=='moved')emitOld(p.i);
    const so=O[p.i],row=mkRow(p.kind==='moved'?'moved':'pair',so,sn,{sim:p.sim});row.renum=so.num!=null&&sn.num!=null&&so.num!==sn.num;row.replaced=p.kind==='replaced';diffPair(so,sn,row);if(p.kind!=='moved')oi=Math.max(oi,p.i+1);
  });emitOld(O.length);
  pairMoves(hunks,loc);
  for(const r of rows)r.changed=r.kind==='added'||r.kind==='removed'||r.kind==='moved'||r.kind==='stub'||r.hunks.length>0||!!r.renum;
  const count=k=>hunks.filter(h=>h.kind===k).length;
  const stats={replace:count('replace'),insert:count('insert'),delete:count('delete'),split:count('split'),join:count('join'),pmoved:count('movein'),added:rows.filter(r=>r.kind==='added').length,removed:rows.filter(r=>r.kind==='removed').length,moved:rows.filter(r=>r.kind==='moved').length,renumbered:rows.filter(r=>r.renum).length,unchanged:rows.filter(r=>!r.changed).length};
  stats.total=stats.replace+stats.insert+stats.delete+stats.split+stats.join+stats.pmoved+stats.added+stats.removed+stats.moved;
  return {rows,hunks,stats,notes,replace,extra:Math.max(ro?ro.other:0,rn?rn.other:0)};
}
const docIdOf=m=>m.docType==='amendment'?((m.running[0]||'The amendment')):(m.running[0]||'The bill');
