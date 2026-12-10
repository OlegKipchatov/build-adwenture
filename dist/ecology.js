import { noise3,seededRandom,landscapeFields } from './landscape.js';
import { isWalkable,terrainHeight } from './terrain.js';
const unit=p=>{const d=Math.hypot(...p);return p.map(v=>v/d);};
const dot=(a,b)=>a.reduce((v,x,i)=>v+x*b[i],0);
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const smooth=t=>{t=Math.max(0,Math.min(1,t));return t*t*(3-2*t);};
export const biomeAt=(p,seed)=>{
  const f=landscapeFields(p,seed),moisture=noise3(p,seed+320,2.7)*.75+noise3(p,seed+480,6)*.25+Math.max(0,1-f.riverDistance/.08)*.22;
  const forest=smooth((moisture-.42)/.19)*smooth((.38-f.height)/.25);
  const clearing=smooth((noise3(p,seed+777,18)-.61)/.16),density=forest*(1-clearing);
  return{forest,density,clearing,moisture,species:noise3(p,seed+521,2.8)>.49?'broadleaf':'conifer',height:f.height,mountains:f.mountains,river:f.riverDistance};
};
export const generateFields=(seed,towns,roads=[])=>{
  const fields=[];
  for(const [townIndex,town] of towns.entries()){
    const random=seededRandom(seed^Math.imul(townIndex+1,77191)),up=town.p,east=unit(cross(Math.abs(up[1])>.9?[1,0,0]:[0,1,0],up)),north=cross(up,east),rotation=random()*Math.PI*2;
    const axis=east.map((v,j)=>v*Math.cos(rotation)+north[j]*Math.sin(rotation)),side=cross(up,axis);
    for(let i=0;i<18&&fields.filter(f=>f.town===town.id).length<5;i++){
      const x=(i%3-1)*.075+(random()-.5)*.02,y=.1+Math.floor(i/3)*.07;
      const center=unit(up.map((v,j)=>v+axis[j]*x+side[j]*y)),width=.05+random()*.018,height=.045+random()*.018;
      if(!isWalkable(center,seed)||biomeAt(center,seed).mountains>.005)continue;
      const corners=[[-1,-1],[1,-1],[1,1],[-1,1]].map(([u,v])=>unit(center.map((n,j)=>n+axis[j]*u*width/2+side[j]*v*height/2)));
      if(corners.some(p=>!isWalkable(p,seed)))continue;
      const heights=corners.map(p=>terrainHeight(p,seed));if(Math.max(...heights)-Math.min(...heights)>.023)continue;
      if(fields.some(f=>dot(f.center,center)>Math.cos(.055)))continue;
      const candidate={center,axis,side,width,height};if(roads.filter(r=>!r.landmark?.townId||r.landmark.townId===town.id).some(road=>road.points.some(p=>{if(dot(p,center)<.995)return false;const {u,v}=fieldCoordinates(p,candidate);return u>-.12&&u<1.12&&v>-.12&&v<1.12;})))continue;
      fields.push({id:town.id+'-field'+i,town:town.id,center,axis,side,width,height,kind:['tilled','crop','fallow'][i%3],windbreak:i%3===0?null:i%2?'east':'north',rotation:random()});
    }
  }
  return fields;
};
export const fieldCoordinates=(p,f)=>({u:Math.atan2(dot(p,f.axis),dot(p,f.center))/f.width+.5,v:Math.asin(Math.max(-1,Math.min(1,dot(p,f.side))))/f.height+.5});
export const insideField=(p,fields)=>fields.some(f=>{if(dot(p,f.center)<.995)return false;const {u,v}=fieldCoordinates(p,f);return u>-.06&&u<1.06&&v>-.06&&v<1.06;});
export const generateWindbreaks=(seed,fields)=>{
  const items=[],random=seededRandom(seed^0x172b6);
  for(const f of fields){if(!f.windbreak)continue;
    const length=f.windbreak==='east'?f.height:f.width,steps=Math.max(4,Math.floor(length/.009));
    for(let row=0;row<2;row++)for(let i=0;i<=steps;i++){
      if(i===Math.floor(steps/2)||random()<.1)continue;
      const along=(i/steps-.5)*length,jitter=(random()-.5)*.003;
      const x=f.windbreak==='east'?f.width/2+.009+row*.007:along+jitter,y=f.windbreak==='east'?along+jitter:f.height/2+.009+row*.007;
      const p=unit(f.center.map((v,j)=>v+f.axis[j]*x+f.side[j]*y));if(!isWalkable(p,seed)||biomeAt(p,seed).forest>.55)continue;
      items.push({p,type:row?'bush':'tree',broadleaf:true,size:.6+random()*.4,rotation:random()*6.28,windbreak:true});
    }
  }
  return items;
};
