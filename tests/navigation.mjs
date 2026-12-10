import assert from 'node:assert/strict';
import { fresh,tick,complete,point,mix,distance,unit,migrate,worldKey } from '../dist/engine.js';
import { isWalkable,terrainType,TREE_SCALE,mountainInfluence,terrainHeight } from '../dist/terrain.js';
import { isNavigable,canTraverse,findRoute,nearestNavigable,navigationStats } from '../dist/navigation.js';

let detours=0;
for(const map of [1,2,3]){
  const s=fresh();s.map=map;const {makeMap}=await import('../dist/engine.js');makeMap(s,123456+map);const key=worldKey(s);
  assert(isNavigable(s.towns[0].p,key));
  for(const enemy of s.targets){assert.equal(terrainType(enemy.p,key),'land');assert(isWalkable(enemy.p,key));assert(isNavigable(enemy.p,key));}
  for(const enemy of s.targets.filter((_,i)=>i%(map===1?1:73)===0)){
    const from=s.towns[0].p,route=findRoute(from,enemy.p,key);assert(route&&route.length,'Каждый враг достижим');
    if(!canTraverse(from,enemy.p,key)){assert(route.length>1);detours++;}
    let previous=from;
    for(const next of route){const steps=Math.max(1,Math.ceil(distance(previous,next)/.002));for(let j=0;j<=steps;j++){const p=mix(previous,next,j/steps);assert.equal(terrainType(p,key),'land','Маршрут не пересекает воду или горы');assert(isWalkable(p,key),'Маршрут сохраняет запас до препятствий');}previous=next;}
  }
  console.log({map,...navigationStats(key),enemies:s.targets.length});
}
assert(detours>20,'Проверка должна включать реальные обходы препятствий');
assert.equal(TREE_SCALE,.6);
let water=null,mountain=null;
for(let i=0;i<1000;i++){const y=1-2*(i+.5)/1000,a=i*2.399963,r=Math.sqrt(1-y*y),p=[Math.sin(a)*r,y,Math.cos(a)*r];if(terrainType(p,1)==='water')water=p;if(terrainType(p,1)==='mountain')mountain=p;}
assert(water&&mountain);assert(!isWalkable(water,1));assert(!isWalkable(mountain,1));assert(isNavigable(nearestNavigable(water,1),1));assert(isNavigable(nearestNavigable(mountain,1),1));assert.equal(findRoute(water,mountain,1),null);
const saved=fresh();saved.version=7;saved.gold=17;saved.bank=12;saved.targets[0].p=water;saved.towns[0].p=mountain;saved.groups[0].p=water;saved.groups[0].state='return';saved.groups[0].carried=3;const migrated=migrate(saved);assert.equal(migrated.version,11);assert.equal(migrated.gold,17);assert.equal(migrated.bank,12);assert.equal(migrated.groups[0].carried,3);assert(isNavigable(migrated.targets[0].p,worldKey(migrated)));assert(isNavigable(migrated.groups[0].p,worldKey(migrated)));assert(isNavigable(migrated.towns[0].p,worldKey(migrated)));assert.equal(migrated.groups[0].route,null);
const moving=fresh();moving.training.damage=4;
for(let i=0;i<8000;i++){tick(moving,.05,()=>{},()=>.5);assert(isWalkable(moving.groups[0].p,worldKey(moving)));assert.equal(terrainType(moving.groups[0].p,worldKey(moving)),'land');}
console.log(`Проверено: генерация на доступной суше, ${detours} обходов, плотная проверка сегментов, движение по суше, миграция и деревья −40%.`);

// Balanced coverage of all eight spherical octants, not only the starting hemisphere.
for(const seed of [57453,892311,774122,999351,123457]){
  const {makeMap}=await import('../dist/engine.js');const s=fresh();makeMap(s,seed);
  const counts=Array(8).fill(0);
  for(const enemy of s.targets){const [x,y,z]=enemy.p;counts[(x>0?1:0)|(y>0?2:0)|(z>0?4:0)]++;assert(findRoute(s.towns[0].p,enemy.p,seed));}
  assert(counts.every(n=>n>=22&&n<=23),`Равномерное покрытие планеты: ${counts}`);
  const snapshot=structuredClone(s),restored=migrate(snapshot);assert.equal(restored.worldSeed,seed);assert.deepEqual(restored.targets,s.targets);
}
const a=fresh(),b=fresh();assert.notEqual(a.worldSeed,b.worldSeed);assert.notDeepEqual(a.targets.map(t=>t.p),b.targets.map(t=>t.p));
const probe=unit([.3,.4,.5]);assert.notEqual(terrainHeight(probe,a.worldSeed),terrainHeight(probe,b.worldSeed));
const {nextMap}=await import('../dist/engine.js');const before=a.worldSeed;nextMap(a);assert.notEqual(a.worldSeed,before);
console.log('Проверено: все 8 секторов по 22–23 врага, достижимость, случайные миры и неизменность карты при загрузке.');
