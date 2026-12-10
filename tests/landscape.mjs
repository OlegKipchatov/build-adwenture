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
