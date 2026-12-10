import { landscapeFields,baseLandscapeFields } from './landscape.js';
// Shared deterministic terrain rules for rendering, spawning, placement and routing.
export const SEA_LEVEL = -.02;
export const TREE_SCALE = .6;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const normalize = p => { const length = Math.hypot(...p); return p.map(v => v / length); };
const mountainSeeds = [[-.58,.52,.62],[.54,-.48,.68],[.77,.6,-.22],[-.35,-.65,-.67],[-.77,.08,-.63],[.11,.82,-.56],[.2,-.92,.34]].map(normalize);
const random = seed => () => { seed|=0; seed=seed+0x6d2b79f5|0; let t=Math.imul(seed^seed>>>15,1|seed); t=t+Math.imul(t^t>>>7,61|t)^t; return ((t^t>>>14)>>>0)/4294967296; };
const worlds = new Map();
const world = seed => {
  if(worlds.has(seed))return worlds.get(seed);
  const rand=random(seed), sphere=()=>{const y=rand()*2-1,a=rand()*Math.PI*2,r=Math.sqrt(1-y*y);return [r*Math.cos(a),y,r*Math.sin(a)];};
  const mountains=[]; for(let i=0;i<7;i++){let p; for(let n=0;n<100;n++){p=sphere();if(mountains.every(q=>p.reduce((v,x,j)=>v+x*q[j],0)<Math.cos(.7)))break;}mountains.push(p);}
  // Bounded sea basins leave broad land corridors around the entire globe.
  const seas=[];for(let i=0;i<12;i++){let p;for(let n=0;n<100;n++){p=sphere();if(seas.every(q=>p.reduce((v,x,j)=>v+x*q.p[j],0)<Math.cos(.6)))break;}seas.push({p,r:.24+rand()*.1});}
  const config={mountains,seas,phase:rand()*Math.PI*2};worlds.set(seed,config);if(worlds.size>8)worlds.delete(worlds.keys().next().value);return config;
};
const centers = map => map>=1000?world(map).mountains:mountainSeeds;
export const mountainInfluence = (p, map) => {
  if(map>=1000)return baseLandscapeFields(p,map).mountains;
  const angle=map>=1000?0:(map-1)*.43,c=Math.cos(angle),s=Math.sin(angle);let peak=0;
  for(const seed of centers(map)){const x=seed[0]*c+seed[2]*s,z=-seed[0]*s+seed[2]*c;
    const dot=p[0]*x+p[1]*seed[1]+p[2]*z;
    const t=clamp((dot-Math.cos(.3))/(1-Math.cos(.3)),0,1);peak=Math.max(peak,t*t*(3-2*t));
  }
  return peak;
};
// Overlapping narrow peaks form a ridge, rather than a radial dome.
const peakLayout = [[-.09,-.025,.77,.13,.105],[.005,.018,1.12,.125,.11],[.102,.053,.85,.115,.1],[-.045,.112,.62,.105,.1],[.075,-.09,.66,.11,.105]];
const mountainRelief = (p, map) => {
  const angle=map>=1000?0:(map-1)*.43,c=Math.cos(angle),s=Math.sin(angle);let result=0;
  for(let i=0;i<centers(map).length;i++){
    const seed=centers(map)[i], center=[seed[0]*c+seed[2]*s,seed[1],-seed[0]*s+seed[2]*c];
    const dot=p[0]*center[0]+p[1]*center[1]+p[2]*center[2];
    if(dot<Math.cos(.3))continue;
    const east=normalize([center[2],0,-center[0]]),north=[center[1]*east[2],center[2]*east[0]-center[0]*east[2],-center[1]*east[0]];
    const x=p[0]*east[0]+p[1]*east[1]+p[2]*east[2],y=p[0]*north[0]+p[1]*north[1]+p[2]*north[2];
    const rotation=i*1.17,u=x*Math.cos(rotation)-y*Math.sin(rotation),v=x*Math.sin(rotation)+y*Math.cos(rotation);
    let peak=0;
    for(const [px,py,height,rx,ry] of peakLayout){
      const dx=(u-px)/rx,dy=(v-py)/ry,r=Math.hypot(dx,dy),a=Math.atan2(dy,dx);
      // Uneven radial buttresses carve gullies down the steep flanks.
      const ribs=1+.12*Math.cos(a*5+i)+.06*Math.sin(a*9+r*5);
      peak=Math.max(peak,height*Math.pow(Math.max(0,1-r/ribs),1.08));
    }
    const envelope=clamp((dot-Math.cos(.3))/(1-Math.cos(.3)),0,1);
    const foothills=.11*Math.pow(envelope,1.6);
    result=Math.max(result,peak+foothills);
  }
  return result;
};
export const terrainHeight = (p, map) => {
  if(map>=1000)return landscapeFields(p,map).height;
  const low=.025+.13*(Math.sin(p[0]*6+map)*.46+Math.cos(p[1]*8-p[2]*4)*.33+Math.sin(p[2]*9+p[0]*5)*.21);
  if(map<1000)return low+mountainRelief(p,map);
  const config=world(map);let basin=0;
  for(const sea of config.seas){const d=Math.acos(clamp(p.reduce((v,x,i)=>v+x*sea.p[i],0),-1,1));basin=Math.max(basin,Math.pow(Math.max(0,1-d/sea.r),.65));}
  const rolling=.012*Math.sin(p[0]*9+config.phase)*Math.cos(p[2]*8-p[1]*5);
  return .055+rolling-.2*basin+mountainRelief(p,map);
};
export const terrainType = (p,map) => {
  if(map>=1000){const f=landscapeFields(p,map);return f.river?'water':f.mountains>.04?'mountain':f.height<SEA_LEVEL?'water':'land';}
  return mountainInfluence(p,map)>.04?'mountain':terrainHeight(p,map)<SEA_LEVEL?'water':'land';
};
// Clearance prevents narrow shoreline or foothill edges from clipping the models.
export const isWalkable = (p,map) => {
  if(map>=1000){const f=landscapeFields(p,map);return !f.river&&f.mountains<=.02&&f.height>=0;}
  return mountainInfluence(p,map)<=.02&&terrainHeight(p,map)>=0;
};
