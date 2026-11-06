/* Reused from NERedliner (app.html), unchanged. */
const PRESET={
  bill:{firstTop:254.1,firstN:23,bodyTop:60.1,perPage:31,enactBreak:true},
  amendment:{firstTop:152.1,firstN:27,bodyTop:78.1,perPage:31,enactBreak:false},
  other:{firstTop:152.1,firstN:27,bodyTop:78.1,perPage:31,enactBreak:false}
};
function extractModel(pages){
  const UL=8.3, ST=4.6, TOL=1.4, r1=v=>Math.round(v*10)/10;
  const paras=[], running=[], front=[], footer=[];
  const perPage=[], firstTops=[]; let prevFull=false;
  pages.forEach((pg,pi)=>{
    const hl=pg.lines; const chars=pg.chars.slice().sort((a,b)=>a.top-b.top||a.x0-b.x0);
    const rows=[]; for(const c of chars){const r=rows[rows.length-1]; if(r&&Math.abs(c.top-r.top)<1.0){r.cs.push(c);}else rows.push({top:c.top,cs:[c]});}
    let count=0, firstTop=null;
    for(const row of rows){
      const cs=row.cs.sort((a,b)=>a.x0-b.x0), top=Math.round(row.top);
      if(top>750){ if(pi===0){const t=cs.map(c=>c.text).join('').trim(); if(t)footer.push(t);} continue; }
      if(top<55){ if(pi===0){const t=cs.filter(c=>c.x0<300).map(c=>c.text).join('').trim(); if(t)running.push(t);} continue; }
      const numcs=cs.filter(c=>c.x1<=90);
      if(!numcs.length||!/^\d+$/.test(numcs.map(c=>c.text).join(''))){
        if(pi===0){
          let t='',px=null; for(const c of cs){if(px!==null&&c.x0-px>2&&c.text!==' '&&!t.endsWith(' '))t+=' ';t+=c.text;px=c.x1;}
          t=t.trim(); if(!t)continue;
          const x0=cs[0].x0,x1=cs[cs.length-1].x1;
          const f={t,top:r1(cs[0].top),size:Math.round(cs[0].size),bold:cs[0].bold};
          if(Math.abs((x0+x1)/2-305)<8&&x0>120)f.cx=r1((x0+x1)/2);else f.x=r1(x0);
          front.push(f);
        }
        continue;
      }
      const body=cs.filter(c=>c.x0>=90); count++;
      if(firstTop===null)firstTop=r1(cs[0].top);
      const bx=body.length?body[0].x0:99, full=body.length?Math.max(...body.map(c=>c.x1))>=537.6:false;
      const runs=[];
      for(const c of body){
        const mid=(c.x0+c.x1)/2;
        const hit=off=>hl.some(l=>Math.abs(l.top-(c.top+off))<TOL&&l.x0-1<=mid&&mid<=l.x1+1);
        const col=c.color, red=!!col&&col.length===3&&col[0]>.6&&col[1]<.3;
        const k=[c.bold,hit(UL),hit(ST),red], last=runs[runs.length-1];
        if(last&&last.b===k[0]&&last.u===k[1]&&last.s===k[2]&&last.r===k[3])last.t+=c.text;
        else runs.push({t:c.text,b:k[0],u:k[1],s:k[2],r:k[3]});
      }
      if(!runs.length){prevFull=false;continue;}
      if(prevFull&&paras.length&&!(bx>110&&paras[paras.length-1].style==='indent')){
        const p=paras[paras.length-1]; if(bx>110)p.style='hang';
        const prev=p.runs, glue=prev[prev.length-1].t.endsWith('-')?'':' ';
        runs[0].t=glue+runs[0].t; for(const r of runs)prev.push(r);
      }else paras.push({style:bx>110?'indent':'flush',runs});
      prevFull=full;
    }
    perPage.push(count); firstTops.push(firstTop);
  });
  for(const p of paras){
    const out=[]; for(const r of p.runs){
      const pc=out.length?out[out.length-1].t.slice(-1):'';                      /* a double space right after a period is real ("Sec. 33.  Sections ..."), keep it; collapse any other run of spaces */
      r.t=r.t.replace(/ {2,}/g,(m,o,s)=>m.length===2&&(o>0?s[o-1]:pc)==='.'?'  ':' ');const l=out[out.length-1];
      if(l&&l.b===r.b&&l.u===r.u&&l.s===r.s&&l.r===r.r)l.t+=r.t;else out.push(r);}
    out.forEach((r,i)=>{if(r.t===' '&&i>0&&i<out.length-1)for(const k of 'usr')if(out[i-1][k]&&out[i+1][k])r[k]=true;});
    const merged=[]; for(const r of out){const l=merged[merged.length-1];
      if(l&&l.b===r.b&&l.u===r.u&&l.s===r.s&&l.r===r.r)l.t+=r.t;else merged.push(r);}
    p.runs=merged;
  }
  if(!paras.length) throw new Error('No numbered text lines were found. This tool reads bills and amendments from the legislature’s drafting system.');
  /* document type */
  const ftxt=front.map(f=>f.t).join(' '), firstText=paras[0].runs.map(r=>r.t).join('');
  let docType='other';
  if(/LEGISLATIVE BILL/i.test(ftxt)||/^A BILL FOR AN ACT/i.test(firstText))docType='bill';
  else if(/AMENDMENT/i.test(ftxt)||/^AM\d+/i.test(running[0]||''))docType='amendment';
  const pre=PRESET[docType], n=pages.length, mid=perPage.slice(1,-1).filter(Boolean);
  const top1=firstTops[0]??pre.firstTop;
  const layout={
    firstTop:top1,
    firstN:docType==='bill'?pageOneCap(top1):(n>1?perPage[0]:pre.firstN),   /* a bill's page 1 is as long as the content makes it (see layout), so what the file happened to hold is not a limit */
    bodyTop:n>1&&firstTops[1]?firstTops[1]:pre.bodyTop,
    perPage:mid.length?Math.max(...mid):pre.perPage,
    enactBreak:docType==='bill'};
  let author='',note='';
  for(const t of footer){const m=t.match(/^Redlined by (.*?)(?: · (.*))?$/); if(m){author=m[1];note=m[2]||'';}}
  return {docType,layout,running,front,paras,author,note};
}
async function modelFromPDF(u8){return extractModel(await PDFR.readAll(u8));}
