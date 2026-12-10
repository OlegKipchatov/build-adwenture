import { nearestTargetByRoute } from './target-selection.js';
import { nearestNavigable, spawnOnLand, findRoute, advanceRoute } from './navigation.js';
export const worldKey=s=>s.worldSeed||s.map;
export const unit=p=>{const n=Math.hypot(...p);return p.map(v=>v/n);};
export const point=(lat,lon)=>[Math.cos(lat)*Math.sin(lon),Math.sin(lat),Math.cos(lat)*Math.cos(lon)];
export const distance=(a,b)=>Math.acos(Math.max(-1,Math.min(1,a.reduce((v,n,i)=>v+n*b[i],0))));
export const mix=(a,b,t)=>{const d=distance(a,b);if(d<.001)return [...b];return unit(a.map((v,i)=>(v*Math.sin((1-t)*d)+b[i]*Math.sin(t*d))/Math.sin(d)));};
// AdVenture Capitalist model: geometric prices, linear production, milestone multipliers.
export const COST_GROWTH=1.07;
export const milestoneMultiplier=level=>Math.pow(2,[25,50,100,200,300,400,500].filter(n=>level>=n).length);
export const discount=s=>Math.min(.8,s.perks.discount?(.1+(s.perks.discount-1)*.01):0);
export const upgradeCost=(s,key)=>Math.max(1,Math.ceil(({damage:5,attack:8,crit:10,move:5}[key])*Math.pow(COST_GROWTH,s.training[key]-1)*(1-discount(s))-1e-8));
export const upgradeCap={damage:10000,attack:96,crit:51,move:451};
export const stats=s=>{const level=s.training.damage,multiplier=milestoneMultiplier(level),minDamage=level*multiplier,maxDamage=(2*level+3)*multiplier;return{minDamage,maxDamage,damage:(minDamage+maxDamage)/2,attack:1/Math.max(.1,2-(s.training.attack-1)*.02),interval:Math.max(.1,2-(s.training.attack-1)*.02),crit:Math.min(1,(s.training.crit-1)*.02),move:.18*Math.min(10,1+(s.training.move-1)*.02)};};
export const mapScale=map=>map===1?1:10*Math.pow(2,map-2);
export const worldProfit=map=>Math.pow(10,map-1);
// All skins share the same maximum health within a world.
export const health=s=>6*Math.pow(4,s.map-1);
export const duration=(s,g,t)=>{const a=stats(s);return health(s,t)/(a.damage*a.attack*(1+a.crit));};
export const perkCap={level:10000,groups:100,gold:10000,discount:71};
export const perkCost=(s,key)=>Math.ceil(({level:10,groups:25,gold:15,discount:20}[key])*Math.pow(1.6,s.perks[key]||0));
export const hireCost=s=>Math.ceil(15*Math.pow(COST_GROWTH,s.groups.length-1));
export const townCost=s=>Math.ceil(25*Math.pow(COST_GROWTH,s.towns.length-1));
export const worldProgress=s=>{const total=s.targets.reduce((n,t)=>n+t.floors,0);return total?s.targets.reduce((n,t)=>n+Math.min(t.done,t.floors),0)/total:0;};
export const crowns=s=>{const progress=worldProgress(s),factor=worldProfit(s.map),previous=s.map>1?150*(factor-1)/9:0;return Math.floor(previous+Math.floor(progress*100+1e-8)*factor+(progress>=1?50*factor:0)+1e-8);};
export const monsterCount=map=>180*mapScale(map);
const newTarget=(s,i)=>({id:'m'+i,kind:'monster',p:spawnOnLand(i,worldKey(s)),floors:1,skin:(i+s.map-1)%6,done:0,reserved:null});
export const expandMap=s=>{const ids=new Set(s.targets.map(t=>t.id));for(let i=0;i<monsterCount(s.map);i++)if(!ids.has('m'+i))s.targets.push(newTarget(s,i));s.targets.forEach(t=>{if(!Number.isInteger(t.skin))t.skin=(Number(t.id.slice(1))+s.map-1)%6;});};
export const migrate=old=>{
  if(!old||![2,3,4,5,6,7,8,9,10,11].includes(old.version))return fresh();
  old.perks={level:0,groups:0,gold:0,discount:0,...old.perks};
  if(!old.training){const level=Math.max(1+old.perks.level,...old.groups.map(g=>g.level||1));old.training={damage:level,attack:1,crit:1,move:1};}
  if(old.version<7){
    const removed=new Set(old.targets.filter(t=>t.kind!=='monster').map(t=>t.id));
    old.targets=old.targets.filter(t=>t.kind==='monster');old.targets.forEach(t=>{t.floors=1;t.done=Math.min(1,t.done);});expandMap(old);
    const targets=new Map(old.targets.map(t=>[t.id,t]));
    for(const g of old.groups){
      g.carried=Math.max(0,g.carried||0);g.recovery=0;g.recoveryDuration=0;delete g.attackAnim;delete g.attackDuration;
      if(g.state==='clear'&&!removed.has(g.target)&&targets.has(g.target)){
        const ratio=Number.isFinite(g.hp)&&g.maxHp>0?g.hp/g.maxHp:Math.max(.01,g.remaining/g.total);
        g.maxHp=health(old);g.hp=g.maxHp*ratio;g.total=duration(old,g,targets.get(g.target));g.remaining=g.total*ratio;g.cooldown=stats(old).interval;
      }else{g.state='return';g.target=null;g.remaining=0;}
    }
    for(const t of old.targets)if(t.reserved&&!old.groups.some(g=>g.id===t.reserved&&g.target===t.id&&g.state==='clear'))t.reserved=null;
    old.cleared=old.targets.reduce((n,t)=>n+t.done,0);
  }
  if(old.version<11||!old.worldSeed){
    old.worldSeed=newWorldSeed();
    old.towns=old.towns.map(t=>({...t,p:nearestNavigable(t.p,worldKey(old))}));
    old.targets=old.targets.map((t,i)=>({...t,p:spawnOnLand(i,worldKey(old))}));
    for(const g of old.groups){g.p=nearestNavigable(g.p,worldKey(old));if(g.state==='clear'){const t=old.targets.find(t=>t.id===g.target);if(t)g.p=[...t.p];}g.route=null;g.routeIndex=0;g.routeTarget=null;g.returnBaseId=null;}
  }
  old.version=11;for(const g of old.groups)delete g.level;return old;
};

export const reward=(s,t)=>Math.round(worldProfit(s.map)*(1+s.perks.gold*.2)*100)/100;
const nearest=(p,list)=>{let best=null,score=-Infinity;for(const t of list){const dot=p[0]*t.p[0]+p[1]*t.p[1]+p[2]*t.p[2];if(dot>score){best=t;score=dot;}}return best;};
export const addGroup=s=>{const id=s.nextId++;s.groups.push({id,p:[...s.towns[s.towns.length-1].p],state:'idle',target:null,remaining:0,carried:0,recovery:0,baseId:s.towns[s.towns.length-1].id});};
export const newWorldSeed=()=>1000+Math.floor(Math.random()*2147482000);
export const makeMap=(s,seed=newWorldSeed())=>{s.worldSeed=seed;s.towns=[{id:'home',p:nearestNavigable(point(.12,0),worldKey(s))}];s.targets=[];expandMap(s);s.groups.forEach(g=>Object.assign(g,{p:[...s.towns[0].p],state:'idle',target:null,carried:0,remaining:0,recovery:0,recoveryDuration:0,baseId:s.towns[0].id,route:null,routeIndex:0,routeTarget:null,returnBaseId:null,returnTownCount:0}));};
export const fresh=(perks={level:0,groups:0,gold:0,discount:0},bank=0)=>{const s={version:11,training:{damage:1+perks.level,attack:1,crit:1,move:1},map:1,gold:0,bank,perks:{level:0,groups:0,gold:0,discount:0,...perks},earned:0,cleared:0,nextId:1,groups:[],towns:[],targets:[]};makeMap(s);for(let i=0;i<1+perks.groups;i++)addGroup(s);return s;};
export const nextMap=s=>{s.map++;makeMap(s);};
export const complete=s=>s.targets.every(t=>t.done>=t.floors)&&s.groups.every(g=>g.state==='idle'&&g.carried===0);
export const attackTiming=s=>{const interval=stats(s).interval;return{windup:interval*.7,swing:interval*.3,recovery:Math.min(.18,interval*.15)};};
export const attackPose=(s,g)=>{
  const timing=attackTiming(s);
  if(g.state==='clear'){
    const cooldown=Math.max(0,Math.min(stats(s).interval,g.cooldown));
    if(cooldown<=timing.swing)return{phase:'swing',progress:Math.max(0,Math.min(1,1-cooldown/timing.swing)),first:!(g.strikes>0)};
    return{phase:'windup',progress:Math.max(0,Math.min(1,1-(cooldown-timing.swing)/timing.windup)),first:!(g.strikes>0)};
  }
  if(g.recovery>0)return{phase:'recovery',progress:Math.max(0,Math.min(1,1-g.recovery/g.recoveryDuration))};
  return{phase:'ready',progress:0};
};
export const tick=(s,dt,emit=()=>{},random=Math.random)=>{
  for(const g of s.groups){
    g.recovery=Math.max(0,(g.recovery||0)-dt);
    if(g.state==='idle'){
      const base=nearest(g.p,s.towns);
      if(distance(g.p,base.p)>.001||g.carried>0){g.state='return';g.target=null;continue;}
      g.baseId=base.id;
      const selected=nearestTargetByRoute(s,base);
      if(selected){const t=selected.target;t.reserved=g.id;g.target=t.id;g.state='out';g.route=selected.route;g.routeIndex=0;g.routeTarget='enemy:'+t.id;}
      continue;
    }
    const t=s.targets.find(t=>t.id===g.target);
    if(g.state==='out'||g.state==='return'){
      if(g.state==='return'&&g.recovery>0)continue;
      if(g.state==='return'&&(!g.returnBaseId||g.returnTownCount!==s.towns.length||!s.towns.some(base=>base.id===g.returnBaseId))){g.returnBaseId=nearest(g.p,s.towns).id;g.returnTownCount=s.towns.length;}
      const dest=g.state==='return'?s.towns.find(base=>base.id===g.returnBaseId):t;
      if(!dest){g.state='return';g.target=null;continue;}
      const routeTarget=(g.state==='return'?'base:':'enemy:')+dest.id;
      if(!g.route||g.routeTarget!==routeTarget){g.route=findRoute(g.p,dest.p,worldKey(s));g.routeIndex=0;g.routeTarget=routeTarget;}
      if(!g.route){if(g.state==='out'){if(t)t.reserved=null;g.state='return';g.target=null;}continue;}
      const move=advanceRoute(g.p,g.route,g.routeIndex,dt*stats(s).move/Math.sqrt(mapScale(s.map)));
      g.p=move.p;g.routeIndex=move.index;if(move.heading)g.heading=move.heading;g.gait=(g.gait||0)+move.moved*Math.sqrt(mapScale(s.map));
      if(move.arrived){
        g.route=null;g.routeIndex=0;g.routeTarget=null;
        if(g.state==='return'){
          const value=g.carried||0;
          if(value>0){s.gold+=value;s.earned+=value;emit('deposit',{value,p:[...dest.p],groupId:g.id,baseId:dest.id});}
          g.carried=0;g.baseId=dest.id;g.returnBaseId=null;g.state='idle';g.target=null;
        }else{
          g.state='clear';g.strikes=0;g.maxHp=health(s);g.hp=g.maxHp;g.cooldown=stats(s).interval;g.total=duration(s,g,t);g.remaining=g.total;
        }
      }
      continue;
    }
    if(g.state==='clear'){
      if(!t||t.done){g.state='return';g.target=null;continue;}
      const a=stats(s);g.cooldown-=dt;let swings=0;
      while(g.cooldown<=1e-10&&g.hp>0&&swings++<1000){
        const critical=random()<a.crit,roll=Math.min(1-Number.EPSILON,Math.max(0,random()));
        const damage=(a.minDamage+Math.floor(roll*(a.maxDamage-a.minDamage+1)))*(critical?2:1);
        g.hp=Math.max(0,g.hp-damage);g.cooldown+=a.interval;
        g.strikes=(g.strikes||0)+1;g.recovery=0;g.recoveryDuration=0;
        emit('hit',{p:[...g.p],damage,critical,groupId:g.id,targetId:t.id});
      }
      g.total=g.maxHp/(a.damage*a.attack*(1+a.crit));g.remaining=g.total*g.hp/g.maxHp;
      if(g.hp<=0){
        g.recoveryDuration=attackTiming(s).recovery;g.recovery=g.recoveryDuration;t.done++;t.reserved=null;s.cleared++;g.carried=reward(s,t);g.state='return';g.target=null;g.returnBaseId=nearest(g.p,s.towns).id;g.returnTownCount=s.towns.length;emit('clear',t);
      }
    }
  }
};
