import assert from 'node:assert/strict';
import { tick } from '../dist/engine.js';
import { findRoute,canTraverse } from '../dist/navigation.js';
import { terrainType } from '../dist/terrain.js';
import { nearestTargetByRoute,routeLength } from '../dist/target-selection.js';
const seed=123457,base={id:'home',p:[0,0.11971220728891936,0.9928086358538663]},near={id:'near',p:[-0.5102149869180934,0.6306530856527388,0.5847711968632252],floors:1,done:0,reserved:null,kind:'monster'},fast={id:'fast',p:[-0.24429991427927805,0.8226439356803894,0.5133950788344359],floors:1,done:0,reserved:null,kind:'monster'};
const direct=p=>Math.acos(Math.max(-1,Math.min(1,p.reduce((v,x,i)=>v+x*base.p[i],0))));
assert(direct(near.p)<direct(fast.p));const nearLength=routeLength(base.p,findRoute(base.p,near.p,seed)),fastLength=routeLength(base.p,findRoute(base.p,fast.p,seed));assert(fastLength<nearLength-.1);
const s={worldSeed:seed,map:1,targets:[near,fast],towns:[base],groups:[{id:1,p:[...base.p],state:'idle',carried:0}],training:{damage:1,attack:1,crit:1,move:1},perks:{gold:0},gold:0,earned:0,cleared:0};
const selected=nearestTargetByRoute(s,base);assert.equal(selected.target.id,'fast');assert.equal(selected.length,fastLength);assert.strictEqual(nearestTargetByRoute(s,base).route,selected.route,'Повторный выбор использует кэш');
tick(s,.05);assert.equal(s.groups[0].target,'fast');assert.equal(fast.reserved,1);assert.strictEqual(s.groups[0].route,selected.route,'Группа использует именно тот маршрут, длина которого сравнивалась');assert.equal(s.groups[0].routeTarget,'enemy:fast');
let previous=base.p;for(const next of selected.route){assert(canTraverse(previous,next,seed));previous=next;}
assert.equal(nearestTargetByRoute(s,base).target.id,'near','Зарезервированный враг исключается');near.done=1;assert.equal(nearestTargetByRoute(s,base),null);near.done=0;fast.reserved=null;fast.done=1;assert.equal(nearestTargetByRoute(s,base).target.id,'near');
fast.done=0;fast.p=[...base.p];const moved=nearestTargetByRoute(s,base);assert.equal(moved.target.id,'fast');assert(moved.length<1e-6);assert.notStrictEqual(moved.route,selected.route,'Перемещение цели сбрасывает её кэш');
let water=null;for(let i=0;i<1000;i++){const y=1-2*(i+.5)/1000,a=i*2.399963,r=Math.sqrt(1-y*y),p=[Math.cos(a)*r,y,Math.sin(a)*r];if(terrainType(p,seed)==='water'&&(!water||direct(p)<direct(water)))water=p;}
assert(water&&direct(water)<nearLength);const unreachable={id:'unreachable',p:water,floors:1,done:0,reserved:null};
s.targets=[unreachable,near];assert.equal(nearestTargetByRoute(s,base).target.id,'near','Недостижимая цель пропускается');
// A different target array invalidates the world's route cache.
s.targets=[{...near,p:[...base.p],done:0}];assert.equal(nearestTargetByRoute(s,base).target.id,'near');assert.equal(routeLength(base.p,null),Infinity);
console.log({directNear:direct(near.p),directFast:.9170260050506066,routeNear:nearLength,routeFast:fastLength,selected:'fast'});
