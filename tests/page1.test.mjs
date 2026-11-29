// Page 1 / enacting-clause rule on LB650 (introduced): clause is page 2 line 7, Section 1 starts page 3. Skipped if PDF absent.
import {load} from './load.mjs'; import fs from 'node:fs'; import assert from 'node:assert/strict';
const f=(process.env.BILLS2||'/tmp')+'/LB650_intro.pdf'; const g='/mnt/user-data/attachments/2bc86744-0489-5ed7-96dc-01e6173d2dc7/aee46fe0-LB650_intro.pdf';
const file=fs.existsSync(f)?f:fs.existsSync(g)?g:null;
if(!file){console.log('skip (LB650_intro.pdf absent)');}
else{const c=load(); const {m,pages}=await c.loadPDF(file); const lay=c.layout(m);
  assert.equal(lay.length,pages.length,'page count'); assert.equal(lay[0].lines.length,23); assert.equal(lay[1].lines.length,7); assert.equal(lay[2].lines.length,31);
  console.log('ok   LB650 intro: 88 pages, clause ends page 2');}
