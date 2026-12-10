import { isWalkable, terrainHeight, mountainInfluence } from './terrain.js';
const normalize=p=>{const n=Math.hypot(...p);return p.map(v=>v/n);};
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const angle=(a,b)=>Math.acos(Math.max(-1,Math.min(1,dot(a,b))));
const interpolate=(a,b,t)=>{const d=angle(a,b);if(d<1e-8)return [...b];const sin=Math.sin(d);return normalize(a.map((v,i)=>(v*Math.sin((1-t)*d)+b[i]*Math.sin(t*d))/sin));};
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const clearPoint=(p,map,clearance)=>{
  if(!isWalkable(p,map))return false;if(!clearance)return true;
  const east=normalize(cross(p,Math.abs(p[1])>.9?[1,0,0]:[0,1,0])),north=cross(p,east);
  for(let i=0;i<8;i++){const a=i*Math.PI/4,q=normalize(p.map((v,j)=>v+clearance*(east[j]*Math.cos(a)+north[j]*Math.sin(a))));if(!isWalkable(q,map))return false;}
  return true;
};
export const canTraverse=(a,b,map,clearance=0)=>{
  if(clearance&&(!clearPoint(a,map,clearance)||!clearPoint(b,map,clearance)))return false;
  if(angle(a,b)<1e-8)return clearPoint(a,map,clearance);
  const side=clearance?normalize(cross(a,b)):null;
  const steps=Math.max(1,Math.ceil(angle(a,b)/.002));
  for(let i=0;i<=steps;i++){const p=interpolate(a,b,i/steps);if(!isWalkable(p,map))return false;
    if(side)for(const sign of [-1,1])if(!isWalkable(normalize(p.map((v,j)=>v+side[j]*clearance*sign)),map))return false;
    if(i>0&&i<steps&&(terrainHeight(p,map)<.004||mountainInfluence(p,map)>.012))return false;}
  return true;
};
let mesh=null;
const createMesh=()=>{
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
const cache=new Map();
const navigation=(map,clearance=0)=>{
  const key=map+':'+clearance;if(cache.has(key))return cache.get(key);mesh??=createMesh();
  const passable=mesh.vertices.map(p=>clearPoint(p,map,clearance));
  const links=mesh.neighbors.map((neighbors,id)=>passable[id]?neighbors.filter(n=>passable[n]&&canTraverse(mesh.vertices[id],mesh.vertices[n],map,clearance)):[]);
  const visited=new Set();let largest=[];
  for(let i=0;i<links.length;i++){if(!passable[i]||visited.has(i))continue;const component=[i];visited.add(i);for(let q=0;q<component.length;q++)for(const n of links[component[q]])if(!visited.has(n)){visited.add(n);component.push(n);}if(component.length>largest.length)largest=component;}
  const members=new Set(largest),graph={vertices:mesh.vertices,links,ids:largest,members,clearance};cache.set(key,graph);if(cache.size>8)cache.delete(cache.keys().next().value);return graph;
};
const candidates=(p,graph)=>graph.ids.map(id=>({id,score:dot(p,graph.vertices[id])})).sort((a,b)=>b.score-a.score);
const anchor=(p,map,graph)=>{
  if(!clearPoint(p,map,graph.clearance))return null;
  for(const c of candidates(p,graph).slice(0,20)){
    if(c.score<Math.cos(.16))break;
    if(canTraverse(p,graph.vertices[c.id],map,graph.clearance))return c.id;
  }
  return null;
};
export const isNavigable=(p,map)=>anchor(p,map,navigation(map))!==null;
export const nearestNavigable=(p,map,clearance=0)=>{
  const graph=navigation(map,clearance);if(anchor(p,map,graph)!==null)return [...p];
  const best=candidates(p,graph)[0];if(!best)throw new Error('No connected land on this world');return [...graph.vertices[best.id]];
};
const random=seed=>()=>{seed|=0;seed=seed+0x6d2b79f5|0;let t=Math.imul(seed^seed>>>15,1|seed);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};
export const spawnOnLand=(id,map)=>{
  const rand=random((id+1)*0x45d9f3b^map*0x119de1f3);
  for(let attempt=0;attempt<256;attempt++){const octant=id%8,y=rand()*(octant&2?1:-1),a=rand()*Math.PI/2,r=Math.sqrt(1-y*y),p=[Math.sin(a)*r*(octant&1?1:-1),y,Math.cos(a)*r*(octant&4?1:-1)];if(isWalkable(p,map)&&isNavigable(p,map))return p;}
  const graph=navigation(map);return [...graph.vertices[graph.ids[(id*97)%graph.ids.length]]];
};
class MinHeap{
  constructor(){this.items=[];}
  push(id,score){const item={id,score};let i=this.items.length;this.items.push(item);while(i>0){const parent=(i-1)>>1;if(this.items[parent].score<=score)break;this.items[i]=this.items[parent];i=parent;}this.items[i]=item;}
  pop(){if(!this.items.length)return null;const top=this.items[0],last=this.items.pop();if(this.items.length){let i=0;while(i*2+1<this.items.length){let child=i*2+1;if(child+1<this.items.length&&this.items[child+1].score<this.items[child].score)child++;if(this.items[child].score>=last.score)break;this.items[i]=this.items[child];i=child;}this.items[i]=last;}return top;}
}
export const findRoute=(from,to,map,clearance=0)=>{
  if(canTraverse(from,to,map,clearance))return [[...to]];
  const graph=navigation(map,clearance),start=anchor(from,map,graph),goal=anchor(to,map,graph);if(start===null||goal===null)return null;
  const scores=new Float64Array(graph.vertices.length).fill(Infinity),previous=new Int32Array(graph.vertices.length).fill(-1),closed=new Uint8Array(graph.vertices.length),queue=new MinHeap();
  scores[start]=0;queue.push(start,angle(graph.vertices[start],graph.vertices[goal]));
  while(queue.items.length){const current=queue.pop().id;if(closed[current])continue;if(current===goal)break;closed[current]=1;
    for(const n of graph.links[current]){if(!graph.members.has(n))continue;const score=scores[current]+angle(graph.vertices[current],graph.vertices[n]);if(score<scores[n]){scores[n]=score;previous[n]=current;queue.push(n,score+angle(graph.vertices[n],graph.vertices[goal]));}}
  }
  if(!Number.isFinite(scores[goal]))return null;
  const path=[[...to]];for(let id=goal;id!==-1;id=previous[id]){path.unshift(graph.vertices[id]);if(id===start)break;}path.unshift([...from]);
  const simplified=[];let i=0;while(i<path.length-1){let next=path.length-1;while(next>i+1&&!canTraverse(path[i],path[next],map,clearance))next--;simplified.push([...path[next]]);i=next;}
  return simplified;
};
export const advanceRoute=(from,route,index,budget)=>{
  let p=[...from],moved=0,heading=null;
  while(index<route.length){const target=route[index],d=angle(p,target);if(d<1e-8){p=[...target];index++;continue;}if(budget<=1e-10)break;
    heading=normalize(target.map((v,i)=>v-p[i]*Math.cos(d)));
    const step=Math.min(d,budget);p=step>=d?[...target]:interpolate(p,target,step/d);budget-=step;moved+=step;if(step>=d)index++;
  }
  return{p,index,moved,heading,arrived:index>=route.length};
};
export const navigationStats=map=>{const graph=navigation(map);return{vertices:graph.vertices.length,reachable:graph.ids.length};};
