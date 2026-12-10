import { biomeAt,insideField,generateWindbreaks } from './ecology.js';
import { seededRandom,vegetationDensity } from './landscape.js';
import { spawnOnLand,findRoute,canTraverse,nearestNavigable } from './navigation.js';
import { isWalkable } from './terrain.js';
const dot=(a,b)=>a.reduce((v,x,i)=>v+x*b[i],0);
const normalize=p=>{const d=Math.hypot(...p);return p.map(v=>v/d);};
const distance=(a,b)=>Math.acos(Math.max(-1,Math.min(1,dot(a,b))));
const interpolate=(a,b,t)=>{const d=distance(a,b);if(d<1e-8)return [...b];return normalize(a.map((x,i)=>(x*Math.sin((1-t)*d)+b[i]*Math.sin(t*d))/Math.sin(d)));};
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const ROAD_CLEARANCE=.018;
const roadRoute=(a,b,seed)=>findRoute(a,b,seed,ROAD_CLEARANCE);
const roundedPath=(polyline,seed,closed=false)=>{
  const corners=closed?polyline.slice(0,-1):polyline,controls=closed?[]:[corners[0]];
  for(let i=closed?0:1;i<(closed?corners.length:corners.length-1);i++){
    const a=corners[(i-1+corners.length)%corners.length],corner=corners[i],b=corners[(i+1)%corners.length],before=distance(a,corner),after=distance(corner,b);
    if(before<1e-7||after<1e-7)continue;
    let trim=Math.min(.18,before*.42,after*.42),curve=null;
    for(let attempt=0;attempt<10;attempt++,trim*=.5){
      const start=interpolate(corner,a,trim/before),end=interpolate(corner,b,trim/after),candidate=[];
      for(let j=0;j<=64;j++){const t=j/64;candidate.push(normalize(start.map((v,k)=>(1-t)*(1-t)*v+2*(1-t)*t*corner[k]+t*t*end[k])));}
      if(candidate.every((p,j)=>isWalkable(p,seed)&&(!j||canTraverse(candidate[j-1],p,seed,ROAD_CLEARANCE)))){curve=candidate;break;}
    }
    controls.push(...(curve||[corner]));
  }
  controls.push(closed?controls[0]:corners[corners.length-1]);
  const points=[controls[0]];
  for(let i=1;i<controls.length;i++){
    const from=points[points.length-1],to=controls[i],d=distance(from,to);if(d<1e-7)continue;
    const steps=Math.max(1,Math.ceil(d/.0015));for(let j=1;j<=steps;j++)points.push(interpolate(from,to,j/steps));
  }
  points[points.length-1]=[...(closed?points[0]:corners[corners.length-1])];
  return points;
};
const routeThrough=(waypoints,seed)=>{
  const path=[[...waypoints[0]]];
  for(let i=1;i<waypoints.length;i++){const route=roadRoute(path[path.length-1],waypoints[i],seed);if(!route)throw new Error('Unreachable road landmark');for(const p of route)if(distance(path[path.length-1],p)>.00001)path.push(p);}
  return path;
};
const closestPoint=(p,points)=>{let index=0,score=-Infinity;for(let i=0;i<points.length-1;i++){const v=dot(p,points[i]);if(v>score){index=i;score=v;}}return index;};
// One permanent stone loop; every other road is a dirt access trail to a landmark.
export const generateRoads=(seed,home,settlements=[])=>{
  const random=seededRandom(seed^0x73ac10),normal=normalize(cross(home,Math.abs(home[1])>.8?[1,0,0]:[0,1,0])),side=cross(home,normal),rotation=random()*Math.PI*2;
  const tangent=normal.map((v,i)=>v*Math.cos(rotation)+side[i]*Math.sin(rotation));
  const stops=Array.from({length:32},(_,i)=>normalize(home.map((v,j)=>v*Math.cos(i*Math.PI/16)+tangent[j]*Math.sin(i*Math.PI/16)))).filter(p=>isWalkable(p,seed)).map(p=>nearestNavigable(p,seed,ROAD_CLEARANCE));
  if(stops.length<4)throw new Error('Insufficient land for trunk loop');
  stops.push(stops[0]);
  const trunk={id:'trunk',kind:'stone',closed:true,points:roundedPath(routeThrough(stops,seed),seed,true),parent:-1,landmark:null};
  const roads=[trunk],junctions=[];
  const attach=(destination,landmark)=>{
    destination=nearestNavigable(destination,seed,ROAD_CLEARANCE);
    let index=closestPoint(destination,trunk.points);
    // Distinct three-way junctions, separated along the trunk.
    if(landmark.type!=='settlement'&&junctions.some(p=>distance(p,trunk.points[index])<.16))return;
    const start=trunk.points[index],separation=distance(start,destination);if(separation<(landmark.type==='settlement'?.005:.075))return;
    const choices=[trunk.points[(index+60)%(trunk.points.length-1)],trunk.points[(index-60+trunk.points.length-1)%(trunk.points.length-1)]];
    let guide=choices.sort((a,b)=>distance(a,destination)-distance(b,destination))[0];guide=interpolate(start,guide,Math.min(1,separation*.3/Math.max(.001,distance(start,guide))));
    let route=roadRoute(guide,destination,seed);if(!route)return;
    const incoming=normalize(guide.map((v,j)=>v*dot(start,guide)-start[j])),outgoing=normalize(route[0].map((v,j)=>v-guide[j]*dot(guide,route[0])));
    if(dot(incoming,outgoing)<-.4){guide=null;route=roadRoute(start,destination,seed);}
    const points=roundedPath([start,...(guide?[guide]:[]),...route],seed);
    roads.push({id:'trail'+roads.length,kind:'dirt',closed:false,points,parent:0,junction:index,landmark:{...landmark,p:[...destination]}});junctions.push(start);
  };
  attach(home,{type:'settlement'});
  for(let sector=0;sector<8;sector++){
    const candidates=Array.from({length:5},(_,i)=>spawnOnLand(8000+sector+i*8,seed));
    const destination=candidates.sort((a,b)=>distance(b,trunk.points[closestPoint(b,trunk.points)])-distance(a,trunk.points[closestPoint(a,trunk.points)]))[0];
    attach(destination,{type:['ruins','grove','camp'][sector%3]});
  }
  for(const town of settlements)attach(town.p,{type:'settlement',townId:town.id});
  return roads;
};
export const generateVegetation=(seed,count,fields=[])=>{
  const rand=seededRandom(seed^0x4ab981),items=[];
  for(let i=0;i<count;i++){
    const y=1-2*(i+.5)/count,a=i*2.399963+(rand()-.5)*.045,r=Math.sqrt(1-y*y),p=[Math.cos(a)*r,y,Math.sin(a)*r];
    if(!isWalkable(p,seed))continue;
    if(insideField(p,fields))continue;
    const biome=biomeAt(p,seed),density=biome.density;
    const roll=rand();let type;
    if(biome.height>.45)continue;
    if(density>.5&&roll<.024)type='deadwood';
    else if(roll<.012&&biome.height>.1)type='rock';
    else if(density>.35&&roll<density*.9)type='tree';
    else if(roll<density*.35+.025)type='bush';
    else if(density<.2&&rand()<.006)type='tree';
    else if(rand()<.24)type=biome.clearing>.4||biome.river<.04?'flowers':'grass';
    else if(roll<.012)type='tree';else continue;
    const broadleaf=rand()<.86?biome.species==='broadleaf':biome.species!=='broadleaf';
    items.push({p,type,broadleaf,size:.65+rand()*.65,rotation:rand()*Math.PI*2});
  }
  return [...items,...generateWindbreaks(seed,fields)];
};
