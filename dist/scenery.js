import { seededRandom,vegetationDensity } from './landscape.js';
import { spawnOnLand,findRoute,canTraverse } from './navigation.js';
import { isWalkable } from './terrain.js';
const dot=(a,b)=>a.reduce((v,x,i)=>v+x*b[i],0);
const normalize=p=>{const d=Math.hypot(...p);return p.map(v=>v/d);};
const distance=(a,b)=>Math.acos(Math.max(-1,Math.min(1,dot(a,b))));
const interpolate=(a,b,t)=>{const d=distance(a,b);if(d<1e-8)return [...b];return normalize(a.map((x,i)=>(x*Math.sin((1-t)*d)+b[i]*Math.sin(t*d))/Math.sin(d)));};
// A single rooted network grows by attaching every branch to an existing road.
const roundedPath=(polyline,seed)=>{
  const controls=[polyline[0]];
  for(let i=1;i<polyline.length-1;i++){
    const a=polyline[i-1],corner=polyline[i],b=polyline[i+1],before=distance(a,corner),after=distance(corner,b);
    if(before<1e-7||after<1e-7)continue;
    let trim=Math.min(.09,before*.35,after*.35),curve=null;
    for(let attempt=0;attempt<10;attempt++,trim*=.5){
      const start=interpolate(corner,a,trim/before),end=interpolate(corner,b,trim/after),candidate=[];
      for(let j=0;j<=48;j++){const t=j/48;candidate.push(normalize(start.map((v,k)=>(1-t)*(1-t)*v+2*(1-t)*t*corner[k]+t*t*end[k])));}
      if(candidate.every((p,j)=>isWalkable(p,seed)&&(!j||canTraverse(candidate[j-1],p,seed)))){curve=candidate;break;}
    }
    controls.push(...(curve||[corner]));
  }
  controls.push(polyline[polyline.length-1]);
  const points=[controls[0]];
  for(let i=1;i<controls.length;i++){
    const from=points[points.length-1],to=controls[i],d=distance(from,to);if(d<1e-7)continue;
    const steps=Math.max(1,Math.ceil(d/.004));for(let j=1;j<=steps;j++)points.push(interpolate(from,to,j/steps));
  }
  return points;
};
export const generateRoads=(seed,home)=>{
  const pending=Array.from({length:28},(_,i)=>({id:i,p:spawnOnLand(8000+i,seed)})),roads=[],network=[{p:[...home],road:-1,index:0}];
  while(pending.length){
    let best=null;
    for(let i=0;i<pending.length;i++)for(const anchor of network){const d=distance(pending[i].p,anchor.p);if(!best||d<best.d)best={i,anchor,d};}
    const target=pending.splice(best.i,1)[0],junction=best.anchor;
    let start=junction.p,guide=null;
    if(junction.road>=0){
      const parent=roads[junction.road].points,choices=[parent[Math.max(0,junction.index-10)],parent[Math.min(parent.length-1,junction.index+10)]];
      guide=choices.filter(p=>distance(start,p)>.005).sort((a,b)=>distance(a,target.p)-distance(b,target.p))[0];
      if(guide)guide=interpolate(start,guide,Math.min(1,best.d*.3/distance(start,guide)));
    }
    let route=findRoute(guide||start,target.p,seed);
    if(guide&&route?.length){
      const incoming=normalize(guide.map((v,j)=>v*dot(start,guide)-start[j])),outgoing=normalize(route[0].map((v,j)=>v-guide[j]*dot(guide,route[0])));
      if(dot(incoming,outgoing)<-.5){guide=null;route=findRoute(start,target.p,seed);}
    }
    if(!route)throw new Error('Road destination is unreachable');
    const polyline=[start,...(guide?[guide]:[]),...route],points=roundedPath(polyline,seed);
    if(points.length<2)continue;
    // Junctions are immutable points on the parent. Rounding never moves endpoints.
    const road={kind:roads.length%3===0?'stone':'dirt',points,parent:junction.road,junction:junction.index,destination:target.id};
    const id=roads.length;roads.push(road);
    for(let i=0;i<points.length;i+=6)network.push({p:points[i],road:id,index:i});
    network.push({p:points[points.length-1],road:id,index:points.length-1});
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
