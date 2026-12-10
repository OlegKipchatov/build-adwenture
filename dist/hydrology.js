import { createSphereGrid } from './sphere-grid.js';
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const unit=p=>{const d=Math.hypot(...p);return p.map(v=>v/d);};
const cache=new Map();let grid;
// Priority flood assigns an outlet to every inland depression before selecting streams.
export const drainage=(seed,base)=>{
  if(cache.has(seed))return cache.get(seed);grid??=createSphereGrid();
  const {vertices,neighbors}=grid,n=vertices.length,raw=vertices.map(p=>base(p,seed)),level=new Float64Array(n).fill(Infinity),parent=new Int32Array(n).fill(-1),visited=new Uint8Array(n),queue=[];
  const push=(id,value)=>{let i=queue.length;queue.push({id,value});while(i){const p=(i-1)>>1;if(queue[p].value<=value)break;queue[i]=queue[p];i=p;}queue[i]={id,value};};
  const pop=()=>{const top=queue[0],last=queue.pop();if(queue.length){let i=0;while(i*2+1<queue.length){let c=i*2+1;if(c+1<queue.length&&queue[c+1].value<queue[c].value)c++;if(queue[c].value>=last.value)break;queue[i]=queue[c];i=c;}queue[i]=last;}return top;};
  for(let i=0;i<n;i++)if(raw[i].height<-.025){level[i]=-.021;push(i,level[i]);}
  if(!queue.length){let lowest=0;for(let i=1;i<n;i++)if(raw[i].height<raw[lowest].height)lowest=i;level[lowest]=raw[lowest].height;push(lowest,level[lowest]);}
  while(queue.length){const {id}=pop();if(visited[id])continue;visited[id]=1;for(const next of neighbors[id]){const value=Math.max(raw[next].height-.008,level[id]+.00035);if(value<level[next]){level[next]=value;parent[next]=id;push(next,value);}}}
  const candidates=vertices.map((p,id)=>({p,id,h:raw[id].height})).filter(v=>v.h>.15&&v.h<.65).sort((a,b)=>b.h-a.h),sources=[];
  for(const candidate of candidates){if(sources.every(s=>dot(s.p,candidate.p)<Math.cos(.65))){sources.push(candidate);if(sources.length===5)break;}}
  const flow=new Uint16Array(n),paths=[];
  for(const source of sources){const path=[];let id=source.id;for(let steps=0;id>=0&&steps<n;steps++){path.push(id);flow[id]++;if(raw[id].height<-.025)break;id=parent[id];}if(path.length>3)paths.push(path);}
  const upstream=new Map();for(const path of paths)for(let i=1;i<path.length;i++){const id=path[i],child=path[i-1];if(!upstream.has(id)||flow[child]>flow[upstream.get(id)])upstream.set(id,child);}
  const edges=[],seen=new Set();
  for(const path of paths)for(let i=0;i<path.length-1;i++){
    const id=path[i],next=path[i+1];if(seen.has(id))continue;seen.add(id);
    const a=vertices[id],b=vertices[next],length=Math.acos(Math.max(-1,Math.min(1,dot(a,b)))),steps=Math.max(4,Math.ceil(length/.003)),points=[];
    for(let j=0;j<=steps;j++){const t=j/steps,previous=upstream.has(id)?vertices[upstream.get(id)]:a.map((v,k)=>2*v-b[k]),following=parent[next]>=0?vertices[parent[next]]:b.map((v,k)=>2*v-a[k]);
      const p=unit(a.map((v,k)=>(2*t*t*t-3*t*t+1)*v+(t*t*t-2*t*t+t)*(b[k]-previous[k])*.5+(-2*t*t*t+3*t*t)*b[k]+(t*t*t-t*t)*(following[k]-a[k])*.5));points.push({p,level:level[id]*(1-t)+level[next]*t});}
    edges.push({id,parent:next,flow:flow[id],width:.006+Math.sqrt(flow[id])*.003,points});
  }
  // Spatial buckets keep continuous terrain sampling independent of total river length.
  const buckets=new Map(),cell=.08;
  for(const edge of edges)for(const sample of edge.points){
    const q=sample.p.map(v=>Math.floor(v/cell)),entry={...sample,width:edge.width};
    for(let x=-1;x<=1;x++)for(let y=-1;y<=1;y++)for(let z=-1;z<=1;z++){
      const key=[q[0]+x,q[1]+y,q[2]+z].join(':');if(!buckets.has(key))buckets.set(key,[]);buckets.get(key).push(entry);
    }
  }
  const result={edges,sources:sources.map(s=>s.p),paths:paths.map(ids=>ids.map(id=>({p:vertices[id],level:level[id],id,parent:parent[id]}))),sample:p=>{
    const entries=buckets.get(p.map(v=>Math.floor(v/cell)).join(':'));if(!entries)return null;
    let best=null,ratio=16,distance=0;
    for(const sample of entries){const d=(p[0]-sample.p[0])**2+(p[1]-sample.p[1])**2+(p[2]-sample.p[2])**2,r=d/(sample.width*sample.width);if(r<ratio){ratio=r;best=sample;distance=d;}}
    return best?{...best,distance:Math.sqrt(distance),ratio:Math.sqrt(ratio)}:null;
  }};
  cache.set(seed,result);if(cache.size>6)cache.delete(cache.keys().next().value);return result;
};
