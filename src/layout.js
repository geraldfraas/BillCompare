/* Reused from NERedliner (app.html), unchanged. */
/* ---------- layout engine ---------- */
const GLYPH=6, PITCH=22, COLS=73, ICOLS=68, XL=99, XI=127.8, XR=538.2;
const RED='#c00000';
const clone=o=>JSON.parse(JSON.stringify(o));
const isAl=c=>/[A-Za-z0-9]/.test(c||'');
const isDg=c=>/[0-9]/.test(c||'');
const same=(a,b)=>!!a.b===!!b.b&&!!a.u===!!b.u&&!!a.s===!!b.s&&!!a.r===!!b.r;

function tokenize(p){
  const chars=[]; for(const r of p.runs) for(const c of r.t) chars.push({c,b:!!r.b,u:!!r.u,s:!!r.s,r:!!r.r});
  const toks=[]; let cur=[],gap=[];
  for(let i=0;i<chars.length;i++){
    const ch=chars[i];
    if(ch.c===' '){ if(cur.length){toks.push({gap,cells:cur});cur=[];gap=[];} gap.push(ch); continue;}
    cur.push(ch);
    const nx=chars[i+1]&&chars[i+1].c, pv=chars[i-1]&&chars[i-1].c;
    if(ch.c==='-'&&isAl(pv)&&isAl(nx)&&!(isDg(pv)&&isDg(nx))){toks.push({gap,cells:cur});cur=[];gap=[];}
  }
  if(cur.length)toks.push({gap,cells:cur});
  if(toks.length)toks[0].gap=[];
  return toks;
}
function wrapPara(p){
  const toks=tokenize(p), lines=[]; if(!toks.length) return lines;
  const st=p.style||'indent';
  const colsFor=n=>n===0?(st==='indent'?ICOLS:COLS):(st==='hang'?ICOLS:COLS);
  const xFor=n=>n===0?(st==='indent'?XI:XL):(st==='hang'?XI:XL);
  let cur=[],len=0;
  const flush=last=>{const n=lines.length;lines.push({toks:cur,len,last,cols:colsFor(n),x:xFor(n)});cur=[];len=0;};
  for(const t of toks){
    const add=(cur.length?t.gap.length:0)+t.cells.length;
    if(cur.length&&len+add>colsFor(lines.length)) flush(false);
    len+=(cur.length?t.gap.length:0)+t.cells.length; cur.push(t);
  }
  flush(true);
  return lines;
}
function buildSegs(L){
  const toks=L.toks, segs=[]; let x=L.x;
  const nG=toks.slice(1).filter(t=>t.gap.length).length;
  const extra=(!L.last&&nG>0)?((XR-L.x)-L.len*GLYPH)/nG:0;     // fractional justification, like the drafting software
  const push=(text,st,w)=>{segs.push({x,text,w,b:!!st.b,u:!!st.u,s:!!st.s,r:!!st.r});x+=w;};
  toks.forEach((t,i)=>{
    if(i>0&&t.gap.length){
      const g=t.gap, all=k=>g.every(c=>c[k]);
      push(' '.repeat(g.length),{b:all('b'),u:all('u'),s:all('s'),r:all('r')},g.length*GLYPH+extra);
    }
    let run=null;
    for(const c of t.cells){
      if(run&&same(run,c)) run.text+=c.c; else {if(run)push(run.text,run,run.text.length*GLYPH);run={text:c.c,b:c.b,u:c.u,s:c.s,r:c.r};}
    }
    if(run)push(run.text,run,run.text.length*GLYPH);
  });
  return segs;
}
/* A bill's page 1 is content-driven: it holds as many numbered lines as physically fit (the last line starts at 738.1pt, 23 lines
   under the bill cover, 27 under an amendment header), and when the enacting clause lands on page 1 the page ends right after it,
   so Section 1 starts the next page. This holds wherever the clause lands: a long summary that runs onto page 2 (LB650, clause at page 2 line 7) still ends that page after the clause. Changed from NERedliner's page-1-only rule, checked against LB650 (88 pages, every page's line count). */
const ENACT=/^\s*Be it enacted by the people of the State of Nebraska/i;
const pageOneCap=top=>Math.floor((738.1-top)/PITCH+0.01)+1;
function layout(m){
  const all=[]; for(const p of m.paras){
    const Ls=wrapPara(p), en=ENACT.test(p.runs.map(r=>r.t).join(''));
    Ls.forEach((L,j)=>all.push({segs:buildSegs(L),x:L.x,enact:en&&j===Ls.length-1}));
  }
  const LY=m.layout, pages=[]; let i=0;
  do{
    const first=!pages.length, n=first?LY.firstN:LY.perPage, top0=first?LY.firstTop:LY.bodyTop, lines=[];
    for(let k=0;k<n&&i<all.length;k++,i++){
      lines.push({num:k+1,top:top0+k*PITCH,x:all[i].x,segs:all[i].segs});
      if(LY.enactBreak&&all[i].enact){i++;break;}
    }
    pages.push({n:pages.length+1,lines});
  }while(i<all.length);
  return pages;
}
