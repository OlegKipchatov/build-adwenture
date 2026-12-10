import assert from 'node:assert/strict';
import { fresh,makeMap } from '../dist/engine.js';
import { generateRoads,generateVegetation } from '../dist/scenery.js';
import { landscapeFields,noise3 } from '../dist/landscape.js';
import { isWalkable } from '../dist/terrain.js';
import { canTraverse } from '../dist/navigation.js';
const seed=123457,s=fresh();makeMap(s,seed);
const roads=generateRoads(seed,s.towns[0].p);assert(roads.length>5);assert(roads.some(r=>r.kind==='stone'));assert(roads.some(r=>r.kind==='dirt'));
for(const road of roads)for(let i=0;i<road.points.length;i++){assert(isWalkable(road.points[i],seed));if(i)assert(canTraverse(road.points[i-1],road.points[i],seed),'Дорога лежит на проходимой суше');}
const vegetation=generateVegetation(seed,3200);assert(vegetation.length>500);assert.deepEqual(generateVegetation(seed,3200),vegetation);
for(const type of ['tree','bush','grass','flowers'])assert(vegetation.some(v=>v.type===type));
for(const v of vegetation)assert(isWalkable(v.p,seed));
for(const p of [[0,0,1],[1,0,0],[0,1,0]]){assert.deepEqual(landscapeFields(p,seed),landscapeFields(p,seed));assert(Number.isFinite(landscapeFields(p,seed).height));assert(noise3(p,seed)>=0&&noise3(p,seed)<=1);}
assert.notDeepEqual(landscapeFields([.6,.8,0],seed),landscapeFields([.6,.8,0],seed+1));
console.log({roads:roads.length,vegetation:vegetation.length,types:[...new Set(vegetation.map(v=>v.type))]});
// Every road attaches to the already connected network, with an exact shared point.
assert.deepEqual(roads[0].points[0],s.towns[0].p);
let branches=0,maxTurn=0;
const dot=(a,b)=>a.reduce((n,x,i)=>n+x*b[i],0),unit=p=>{const n=Math.hypot(...p);return p.map(v=>v/n);};
for(let r=0;r<roads.length;r++){
  const road=roads[r];
  if(road.parent>=0){assert(road.parent<r);assert.deepEqual(road.points[0],roads[road.parent].points[road.junction]);branches++;}
  else assert.deepEqual(road.points[0],s.towns[0].p);
  for(let i=1;i<road.points.length-1;i++){
    const [a,b,c]=road.points.slice(i-1,i+2),incoming=unit(b.map((v,j)=>v*dot(a,b)-a[j])),outgoing=unit(c.map((v,j)=>v-b[j]*dot(b,c)));
    const turn=Math.acos(Math.max(-1,Math.min(1,dot(incoming,outgoing))))*180/Math.PI;
    if(Number.isFinite(turn))maxTurn=Math.max(maxTurn,turn);
  }
}
assert(branches>20);assert(maxTurn<25,`Резкий поворот дороги: ${maxTurn}`);
console.log({connectedBranches:branches,maxTurn});
