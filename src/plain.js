/* A floor amendment is typed without margin line numbers, so extractModel does not apply. Read it as plain text. */
function extractPlain(pages){
  const lines=[], ids=[];
  for(const pg of pages){
    const rows=[]; for(const c of pg.chars.slice().sort((a,b)=>a.top-b.top||a.x0-b.x0)){const r=rows[rows.length-1]; if(r&&Math.abs(c.top-r.top)<1)r.cs.push(c); else rows.push({top:c.top,cs:[c]});}
    for(const r of rows){
      const cs=r.cs.sort((a,b)=>a.x0-b.x0); let t='',px=null; for(const c of cs){if(px!==null&&c.x0-px>2&&c.text!==' '&&!t.endsWith(' '))t+=' ';t+=c.text;px=c.x1;}
      t=t.trim(); if(!t)continue;
      if(r.top<50||r.top>750){ids.push(t);continue;}
      lines.push(t);
    }
  }
  const plain=lines.join(' ').replace(/\s+/g,' ').trim();
  if(!/Floor Amendment/i.test(plain)) throw new Error('No numbered text lines were found. This tool reads bills and amendments from the legislature’s drafting system.');
  const hdr=ids.join(' '), id=(hdr.match(/FA\d+/)||[''])[0], bill=(plain.match(/Floor Amendment To\s+(LB\d+)/i)||hdr.match(/LB\d+/)||[''])[1]||(hdr.match(/LB\d+/)||[''])[0];
  return {docType:'floor',running:[id,bill],front:[],paras:[],plain,layout:{},author:'',note:''};
}
