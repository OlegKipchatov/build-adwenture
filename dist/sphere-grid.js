const normalize=p=>{const n=Math.hypot(...p);return p.map(v=>v/n);};
export const createSphereGrid=()=>{
  const t=(1+Math.sqrt(5))/2;
  const vertices=[[-1,t,0],[1,t,0],[-1,-t,0],[1,-t,0],[0,-1,t],[0,1,t],[0,-1,-t],[0,1,-t],[t,0,-1],[t,0,1],[-t,0,-1],[-t,0,1]].map(normalize);
  let faces=[[0,11,5],[0,5,1],[0,1,7],[0,7,10],[0,10,11],[1,5,9],[5,11,4],[11,10,2],[10,7,6],[7,1,8],[3,9,4],[3,4,2],[3,2,6],[3,6,8],[3,8,9],[4,9,5],[2,4,11],[6,2,10],[8,6,7],[9,8,1]];
  for(let level=0;level<4;level++){
    const mids=new Map(),next=[];
    const midpoint=(a,b)=>{const key=a<b?a+':'+b:b+':'+a;if(mids.has(key))return mids.get(key);const id=vertices.length;vertices.push(normalize(vertices[a].map((v,i)=>v+vertices[b][i])));mids.set(key,id);return id;};
    for(const [a,b,c] of faces){const ab=midpoint(a,b),bc=midpoint(b,c),ca=midpoint(c,a);next.push([a,ab,ca],[b,bc,ab],[c,ca,bc],[ab,bc,ca]);}faces=next;
  }
  const neighbors=vertices.map(()=>new Set());for(const [a,b,c] of faces)for(const [x,y] of [[a,b],[b,c],[c,a]]){neighbors[x].add(y);neighbors[y].add(x);}
  return{vertices,neighbors:neighbors.map(n=>[...n])};
};
