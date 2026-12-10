import { findRoute } from './navigation.js';
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const distance=(a,b)=>Math.acos(Math.max(-1,Math.min(1,dot(a,b))));
export const routeLength=(from,route)=>{
  if(!route)return Infinity;let length=0,previous=from;
  for(const p of route){length+=distance(previous,p);previous=p;}return length;
};
// Runtime-only caches never enter saves. Each base ranks only available enemies.
const worlds=new WeakMap();
export const nearestTargetByRoute=(state,base)=>{
  const seed=state.worldSeed||state.map;let world=worlds.get(state);
  if(!world||world.targets!==state.targets||world.seed!==seed){world={targets:state.targets,seed,bases:new Map()};worlds.set(state,world);}
  const baseKey=base.id+':'+base.p.join(',');let routes=world.bases.get(baseKey);
  if(!routes){routes=new Map();world.bases.set(baseKey,routes);if(world.bases.size>32)world.bases.delete(world.bases.keys().next().value);}
  const candidates=state.targets.filter(t=>t.done<t.floors&&!t.reserved).map((target,index)=>({target,index,lowerBound:distance(base.p,target.p)})).sort((a,b)=>a.lowerBound-b.lowerBound||a.index-b.index);
  let best=null;
  for(const {target,index,lowerBound} of candidates){
    // The direct arc is only a lower bound: an unseen route cannot beat it.
    if(best&&lowerBound>best.length+1e-10)break;
    let cached=routes.get(target.id);
    if(!cached||cached.position!==target.p.join(',')){
      const route=findRoute(base.p,target.p,seed);cached={position:target.p.join(','),route,length:routeLength(base.p,route)};routes.set(target.id,cached);
    }
    if(!cached.route)continue;
    if(!best||cached.length<best.length-1e-10||Math.abs(cached.length-best.length)<=1e-10&&index<best.index)best={target,route:cached.route,length:cached.length,index};
  }
  return best;
};
