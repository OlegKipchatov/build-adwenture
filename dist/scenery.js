import { seededRandom,vegetationDensity } from './landscape.js';
import { spawnOnLand,findRoute,canTraverse } from './navigation.js';
import { isWalkable } from './terrain.js';
const dot=(a,b)=>a.reduce((v,x,i)=>v+x*b[i],0);
const normalize=p=>{const d=Math.hypot(...p);return p.map(v=>v/d);};
const distance=(a,b)=>Math.acos(Math.max(-1,Math.min(1,dot(a,b))));
const interpolate=(a,b,t)=>{const d=distance(a,b);if(d<1e-8)return [...b];return normalize(a.map((x,i)=>(x*Math.sin((1-t)*d)+b[i]*Math.sin(t*d))/Math.sin(d)));};
// Decorative roads are part of the seeded landscape, never expedition guide lines.
export const generateRoads=(seed,home)=>{
  const nodes=[home,...Array.from({length:24},(_,i)=>spawnOnLand(8000+i,seed))],roads=[],used=new Set();
  for(let i=0;i<nodes.length;i++){
    const neighbors=nodes.map((p,j)=>({p,j,d:distance(nodes[i],p)})).filter(n=>n.j!==i&&n.d>.12&&n.d<1.1).sort((a,b)=>a.d-b.d);
    for(const n of neighbors.slice(0,i===0?3:1)){
      const key=[i,n.j].sort((a,b)=>a-b).join(':');if(used.has(key))continue;used.add(key);
      const route=findRoute(nodes[i],n.p,seed);if(!route)continue;
      const points=[[...nodes[i]]];let from=nodes[i];
      for(const to of route){const steps=Math.max(1,Math.ceil(distance(from,to)/.006));for(let j=1;j<=steps;j++)points.push(interpolate(from,to,j/steps));from=to;}
      if(points.length>2){
        // Round bends without cutting across shores or mountain foothills.
        for(let pass=0;pass<4;pass++)for(let j=1;j<points.length-1;j++){
          const candidate=normalize(points[j].map((x,k)=>x*.5+(points[j-1][k]+points[j+1][k])*.25));
          if(canTraverse(points[j-1],candidate,seed)&&canTraverse(candidate,points[j+1],seed))points[j]=candidate;
        }
        roads.push({kind:roads.length%3===0?'stone':'dirt',points});
      }
    }
  }
  return roads;
};
export const generateVegetation=(seed,count)=>{
  const rand=seededRandom(seed^0x4ab981),items=[];
  for(let i=0;i<count;i++){
    const y=1-2*(i+.5)/count,a=i*2.399963+(rand()-.5)*.045,r=Math.sqrt(1-y*y),p=[Math.cos(a)*r,y,Math.sin(a)*r];
    if(!isWalkable(p,seed))continue;
    const density=vegetationDensity(p,seed);if(rand()>.15+density*.95)continue;
    const roll=rand(),type=density>.56&&roll<.68?'tree':roll<.3?'tree':roll<.67?'bush':roll<.94?'grass':'flowers';
    items.push({p,type,broadleaf:rand()>.42,size:.75+rand()*.5,rotation:rand()*Math.PI*2});
  }
  return items;
};
