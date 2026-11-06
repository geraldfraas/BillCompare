/* Reused from NERedliner (app.html), unchanged. */
/* word alignment (Myers diff on top of a common prefix/suffix trim): map[i] = index in b of a[i], or -1 */
function matchWords(a,b){
  const n=a.length,m=b.length,map=new Int32Array(n).fill(-1);
  let s=0; while(s<n&&s<m&&a[s]===b[s]){map[s]=s;s++;}
  let e=0; while(e<n-s&&e<m-s&&a[n-1-e]===b[m-1-e]){map[n-1-e]=m-1-e;e++;}
  const A=a.slice(s,n-e),B=b.slice(s,m-e),N=A.length,M=B.length;
  if(!N||!M) return map;
  const MAX=Math.min(N+M,3000), off=MAX+1, V=new Int32Array(2*MAX+3), trace=[]; let done=-1;
  for(let d=0;d<=MAX&&done<0;d++){
    trace.push(V.slice(off-d-1,off+d+2));
    for(let k=-d;k<=d;k+=2){
      let x=(k===-d||(k!==d&&V[off+k-1]<V[off+k+1]))?V[off+k+1]:V[off+k-1]+1, y=x-k;
      while(x<N&&y<M&&A[x]===B[y]){x++;y++;}
      V[off+k]=x;
      if(x>=N&&y>=M){done=d;break;}
    }
  }
  if(done<0) return map;                       /* too different to align: the middle counts as replaced */
  let x=N,y=M;
  for(let d=done;d>=0;d--){
    const v=trace[d], g=k=>v[k+d+1], k=x-y, pk=(k===-d||(k!==d&&g(k-1)<g(k+1)))?k+1:k-1, px=g(pk), py=px-pk;
    while(x>px&&y>py){x--;y--;map[s+x]=s+y;}
    x=px;y=py;
  }
  return map;
}
