import assert from 'node:assert/strict';
import {fresh,addGroup,tick,complete,hireCost,upgradeCost,upgradeCap,crowns,worldProgress} from '../dist/engine.js';
// Automated purchasing is a pacing probe, not a prediction of human behavior.
const s=fresh();let seconds=0;
for(;seconds<7200&&!complete(s);seconds+=.1){tick(s,.1,()=>{},()=>1);if(Math.floor(seconds*10)%20===0){const options=Object.keys(s.training).filter(k=>s.training[k]<upgradeCap[k]).map(k=>({key:k,cost:upgradeCost(s,k)}));options.push({key:'group',cost:hireCost(s)});options.sort((a,b)=>a.cost-b.cost);const choice=options[0];if(choice.cost<=s.gold){s.gold-=choice.cost;if(choice.key==='group')addGroup(s);else s.training[choice.key]++;}}}
assert(complete(s),'Первый мир с покупками должен завершиться за 2 часа симуляции');assert.equal(crowns(s),150);assert.equal(worldProgress(s),1);console.log(JSON.stringify({firstWorldSeconds:Math.round(seconds),groups:s.groups.length,training:s.training,crowns:crowns(s)}));
const large=fresh();for(let i=0;i<99;i++)addGroup(large);const start=performance.now();for(let i=0;i<3000;i++)tick(large,.033,()=>{},()=>1);console.log(JSON.stringify({engineMsPerTickWith100Groups:(performance.now()-start)/3000,targets:large.targets.length}));
const second=fresh();second.map=2;
const {makeMap}=await import('../dist/engine.js');makeMap(second);for(let i=0;i<99;i++)addGroup(second);const t=performance.now();for(let i=0;i<3000;i++)tick(second,.033,()=>{},()=>.5);console.log(JSON.stringify({secondWorldTargets:second.targets.length,engineMsPerTickWith100GroupsSecondWorld:(performance.now()-t)/3000}));
