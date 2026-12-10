import { drainage } from './hydrology.js';
// Continuous, seed-driven landscape fields. Coordinates are on the unit sphere.
const clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v));
const smooth=t=>{t=clamp(t);return t*t*(3-2*t);};
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const normalize=p=>{const d=Math.hypot(...p);return p.map(v=>v/d);};
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
export const seededRandom=seed=>()=>{seed|=0;seed=seed+0x6d2b79f5|0;let t=Math.imul(seed^seed>>>15,1|seed);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};
const hash=(x,y,z,seed)=>{let h=Math.imul(x,374761393)^Math.imul(y,668265263)^Math.imul(z,2147483647)^seed;h=Math.imul(h^h>>>13,1274126177);return((h^h>>>16)>>>0)/4294967295;};
export const noise3=(p,seed,frequency=1)=>{
  const x=p[0]*frequency,y=p[1]*frequency,z=p[2]*frequency,ix=Math.floor(x),iy=Math.floor(y),iz=Math.floor(z),u=smooth(x-ix),v=smooth(y-iy),w=smooth(z-iz);
  const lerp=(a,b,t)=>a+(b-a)*t;
  return lerp(lerp(lerp(hash(ix,iy,iz,seed),hash(ix+1,iy,iz,seed),u),lerp(hash(ix,iy+1,iz,seed),hash(ix+1,iy+1,iz,seed),u),v),lerp(lerp(hash(ix,iy,iz+1,seed),hash(ix+1,iy,iz+1,seed),u),lerp(hash(ix,iy+1,iz+1,seed),hash(ix+1,iy+1,iz+1,seed),u),v),w);
};
const cache=new Map();
const configuration=seed=>{
  if(cache.has(seed))return cache.get(seed);
  const random=seededRandom(seed),features=[];
  for(let i=0;i<12;i++){
    const y=1-2*(i+.5)/12,a=i*2.399963+random()*.7,r=Math.sqrt(1-y*y),center=[Math.cos(a)*r,y,Math.sin(a)*r];
    const east=normalize(cross(Math.abs(y)>.9?[1,0,0]:[0,1,0],center)),north=cross(center,east),rotation=random()*Math.PI*2;
    const axis=east.map((v,j)=>v*Math.cos(rotation)+north[j]*Math.sin(rotation)),side=cross(center,axis);
    features.push({center,axis,side,phase:random()*6.28,length:.4+random()*.24,width:i<7?.12+random()*.09:.09+random()*.035,height:.7+random()*.48,seed:seed+i*7919,sea:i<7});
  }
  cache.set(seed,features);if(cache.size>8)cache.delete(cache.keys().next().value);return features;
};
export const baseLandscapeFields=(p,seed)=>{
  let sea=0,mountains=0,relief=0;
  for(const f of configuration(seed)){
    if(dot(p,f.center)<Math.cos(f.length+.19))continue;
    const u=Math.atan2(dot(p,f.axis),dot(p,f.center)),v=Math.asin(clamp(dot(p,f.side),-1,1));
    const bend=Math.sin(u/f.length*3.1+f.phase)*.055+Math.sin(u*13+f.phase)*.015;
    const warp=(noise3(p,f.seed,17)-.5)*.045;
    const along=Math.abs(u)/f.length,taper=Math.sqrt(Math.max(0,1-along*along));
    if(!taper)continue;
    const width=f.width*taper*(.85+.28*Math.sin(u*10+f.phase));
    const transverse=Math.abs(v-bend+warp)/width;
    if(f.sea){
      const coast=(noise3(p,f.seed+31,31)-.5)*.24+(noise3(p,f.seed+97,67)-.5)*.1;
      sea=Math.max(sea,smooth((1.12-transverse+coast)/.7)*smooth((1.03-along)*9));
    }else{
      const branchT=(u/f.length+.05)/.72,branchV=bend+Math.sin(f.phase)*branchT*.19;
      const branchTransverse=Math.abs(v-branchV+warp)/(width*.65),branchEnvelope=smooth(branchT*7)*smooth((1-branchT)*5);
      const footprint=Math.max(smooth(1-transverse)*smooth((1-along)*5),smooth(1-branchTransverse)*branchEnvelope*.7);mountains=Math.max(mountains,footprint);
      const peaks=.62+.24*Math.sin(u*23+f.phase)+.14*Math.sin(u*49-f.phase);
      const erosion=.72+.28*(1-Math.abs(noise3(p,f.seed,48)*2-1));
      const ridge=Math.max(Math.pow(Math.max(0,1-transverse),1.25),Math.pow(Math.max(0,1-branchTransverse),1.4)*branchEnvelope*.6);
      relief=Math.max(relief,f.height*ridge*smooth((1-along)*4)*peaks*erosion);
    }
  }
  const rolling=(noise3(p,seed,5)-.5)*.06+(noise3(p,seed+91,14)-.5)*.018;
  return{height:.06+rolling-.2*sea+relief,mountains};
};
export const vegetationDensity=(p,seed)=>noise3(p,seed+2017,7)*.7+noise3(p,seed+987,19)*.3;

export const worldRivers=seed=>drainage(seed,baseLandscapeFields);
export const landscapeFields=(p,seed)=>{
  const fields=baseLandscapeFields(p,seed),river=worldRivers(seed).sample(p);
  if(!river)return {...fields,river:0,riverDistance:1};
  const valley=smooth(1-river.ratio/3.5),channel=smooth((1.45-river.ratio)/.55),bank=Math.max(fields.height,river.level+.008);
  const height=fields.height*(1-valley)+bank*valley;
  return {...fields,height:height*(1-channel)+(river.level-.014)*channel,river:river.ratio<1.1?1:0,riverDistance:river.distance,riverLevel:river.level};
};
