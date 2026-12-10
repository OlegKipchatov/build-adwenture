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
// Exactly one closed, continuously stone trunk. All branches stay dirt and end at visible landmarks.
assert.equal(roads.filter(r=>r.kind==='stone').length,1);const trunk=roads[0];assert(trunk.closed);assert.deepEqual(trunk.points[0],trunk.points.at(-1));
assert(roads.length>=5);let maxTurn=0;
const dot=(a,b)=>a.reduce((n,x,i)=>n+x*b[i],0),unit=p=>{const n=Math.hypot(...p);return p.map(v=>v/n);};
for(const road of roads.slice(1)){assert.equal(road.kind,'dirt');assert.equal(road.parent,0);assert.deepEqual(road.points[0],trunk.points[road.junction]);assert(road.landmark);assert.deepEqual(road.points.at(-1),road.landmark.p);}
for(const road of roads)for(let i=1;i<road.points.length-1;i++){
  const [a,b,c]=road.points.slice(i-1,i+2),incoming=unit(b.map((v,j)=>v*dot(a,b)-a[j])),outgoing=unit(c.map((v,j)=>v-b[j]*dot(b,c)));
  const turn=Math.acos(Math.max(-1,Math.min(1,dot(incoming,outgoing))))*180/Math.PI;if(Number.isFinite(turn))maxTurn=Math.max(maxTurn,turn);
}
assert(maxTurn<25,`Резкий поворот дороги: ${maxTurn}`);
const added=generateRoads(seed,s.towns[0].p,[{id:'extra',p:s.targets[77].p}]);assert.deepEqual(added.slice(0,roads.length),roads,'Новое поселение сохраняет существующую сеть');assert(added.some(r=>r.landmark?.townId==='extra'));
console.log({closedStoneTrunks:1,trails:roads.length-1,maxTurn});

// Clearance is required for the full road ribbon, not just its center line.
for(const road of roads){const halfWidth=(road.kind==='stone'?.115:.062)/10;
  for(let i=1;i<road.points.length-1;i+=5){const p=road.points[i],next=road.points[i+1],t=unit(next.map((v,j)=>v-p[j]*dot(p,next))),side=unit([p[1]*t[2]-p[2]*t[1],p[2]*t[0]-p[0]*t[2],p[0]*t[1]-p[1]*t[0]]);
    for(const sign of [-1,1])assert(isWalkable(unit(p.map((v,j)=>v+side[j]*halfWidth*sign)),seed),'Всё полотно проходит по доступной суше');
  }
}
