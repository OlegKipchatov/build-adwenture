import assert from 'node:assert/strict';
import { worldRivers,baseLandscapeFields } from '../dist/landscape.js';
import { biomeAt,generateFields,insideField,generateWindbreaks } from '../dist/ecology.js';
import { generateVegetation } from '../dist/scenery.js';
import { nearestNavigable } from '../dist/navigation.js';
const seed=123457,rivers=worldRivers(seed);assert(rivers.edges.length>10);assert(rivers.paths.length>=3);
for(const path of rivers.paths){assert(baseLandscapeFields(path[0].p,seed).height>.15);assert(baseLandscapeFields(path.at(-1).p,seed).height<-.025);for(let i=1;i<path.length;i++)assert(path[i].level<path[i-1].level,'Сток всегда направлен вниз');}
for(const edge of rivers.edges)for(let i=1;i<edge.points.length;i++)assert(edge.points[i].level<=edge.points[i-1].level);
const home=nearestNavigable([0,0,1],seed),fields=generateFields(seed,[{id:'home',p:home}]);assert(fields.length>0);assert.deepEqual(generateFields(seed,[{id:'home',p:home}]),fields);
const vegetation=generateVegetation(seed,8000,fields),trees=vegetation.filter(v=>v.type==='tree'&&!v.windbreak);assert(trees.length>100);
const forest=trees.filter(t=>biomeAt(t.p,seed).density>.35).length;assert(forest/trees.length>.85,'Деревья сконцентрированы в лесных массивах');
assert(vegetation.filter(v=>!v.windbreak).every(v=>!insideField(v.p,fields)));assert(generateWindbreaks(seed,fields).length>0);
let clearing=0,open=0;for(let i=0;i<2000;i++){const y=1-2*(i+.5)/2000,a=i*2.399963,r=Math.sqrt(1-y*y),b=biomeAt([Math.cos(a)*r,y,Math.sin(a)*r],seed);if(b.forest>.5&&b.clearing>.5)clearing++;if(b.density<.1)open++;}assert(clearing>0);assert(open>300);
console.log({riverEdges:rivers.edges.length,catchments:rivers.paths.length,fields:fields.length,trees:trees.length,forestShare:forest/trees.length,clearings:clearing});
