import {prepare,stage,ready,fail,paint} from './loading.js';
import { distance, health, mapScale, worldProfit, perkCost, perkCap, discount, worldProgress, upgradeCap, milestoneMultiplier, stats, upgradeCost, hireCost, townCost, crowns, addGroup, complete, tick } from './engine.js';
import { createPlanetRenderer } from './renderer-3d.js';
const $=q=>document.querySelector(q),canvas=$('#planet');
let worldRenderer, s, busy=false, placing=false,selected=null,time=0,last=0,uiTimer=0,saveTimer=0;
try{worldRenderer=createPlanetRenderer(canvas,$('#sceneOverlays'));}catch(error){throw new Error('webgl',{cause:error});}
const loadWorld=async(mode,state)=>{
  if(busy)return;
  busy=true;
  try{
    await stage(mode==='next'?'Открываем новый мир…':mode==='prestige'?'Начинаем новый поход…':mode==='town'?'Строим поселение…':state?'Возвращаемся в мир…':'Создаём планету…');
    const next=mode==='town'?state:await prepare({mode,state});
    await stage('Готовим ландшафт…');
    await worldRenderer.prepareWorld(next,stage,mode==='town');
    await stage('Зажигаем огни поселений…');
    worldRenderer.draw(next,time);
    await paint();
    s=next;
    placing=false;
    selected=null;
    $('#selection').hidden=true;
    render();
    save();
    last=performance.now();
    busy=false;
    ready();
  }catch(error){fail(error);}
};
const names=['Зелёный предел','Янтарные холмы','Туманные земли','Осколок рассвета','Корона мира'];
const fmt=v=>Math.floor(v).toLocaleString('ru');
const toast=msg=>{$('#toast').textContent=msg;$('#toast').classList.add('show');clearTimeout(toast.timer);toast.timer=setTimeout(()=>$('#toast').classList.remove('show'),2500);};
const save=()=>{try{localStorage.setItem('glubzhe-planet-v2',JSON.stringify(s));$('#saved').textContent='Прогресс сохранён';}catch{$('#saved').textContent='Сохранение недоступно';}};
const open=html=>{$('#modalBody').innerHTML=html;$('#modal').showModal();};
const help=()=>open('<h2>Планета приключений</h2><p>Вращай планету пальцем. Масштаб меняется двумя пальцами или колёсиком. Коснись монстра или поселения, чтобы узнать подробности. Нижняя панель: короткое нажатие покупает улучшение, удержание показывает описание и показатели до и после. С клавиатуры подсказка открывается при фокусе, Enter или пробел покупает.</p><p>⚔ Группы отправляются с базы к ближайшему свободному монстру. Общие улучшения действуют на все группы: урон, скорость атаки, шанс крита и скорость похода. Группы не погибают.</p><p>Поход начинается с 0 монет. В первом мире 180 лагерей монстров с одинаковым здоровьем. Победа даёт мешок с 1 монетой; монета начисляется только после доставки на ближайшую базу. Во втором мире 1800 лагерей, добыча и короны ×10; следующие миры удваиваются в размере. Бонус золота из наследия увеличивает эти награды.</p><p>♟ После победы группа с мешком возвращается в ближайшее поселение. После сдачи добычи выбирает ближайшего к этой базе свободного монстра.</p><p>⌂ Основывай поселения на проходимой суше. Моря и горы непроходимы: авантюристы обходят их по суше. Зачисти весь мир и открой следующую карту.</p><p>Улучшения дорожают на 7% за уровень. Урон растёт линейно и удваивается на уровнях 25, 50, 100, затем каждые 100 до 500. Урон начинается с диапазона 1–5. За уровень нижняя граница растёт на 1, верхняя — на 2. Скорость атаки начинается с одного удара за 2 секунды. Улучшение уменьшает интервал на 0,02 секунды до минимума 0,10 секунды; крит — с 0% и растёт на 2 процентных пункта за уровень. Скидка из наследия снижает цены всех четырёх улучшений.</p><p>♛ Престиж даёт короны за процент зачистки текущего и пройденных миров, а не за золото. Престиж начинает новый поход. Короны и купленные за них улучшения остаются навсегда.</p>');
$('#help').onclick=help;$('#close').onclick=()=>$('#modal').close();$('#modal').onclick=e=>{if(e.target===$('#modal'))$('#modal').close();};
const svg=body=>`<svg viewBox="0 0 24 24" aria-hidden="true">${body}</svg>`;
const upgradeInfo={
damage:{title:'Урон',description:'Каждый удар случайно выбирает урон внутри диапазона. Улучшение расширяет обе границы для всех групп.',icon:svg('<path d="m14 3 7 0 0 7-11 11-7-7L14 3ZM4 20l5-5M2 18l4 4M12 12l5-5"/>'),value:a=>`${a.minDamage}–${a.maxDamage}`},
attack:{title:'Скорость атаки',description:'Уменьшает интервал между ударами всех групп на 0,02 секунды. Минимальный интервал — 0,10 секунды.',icon:svg('<path d="m14 2-9 12h6l-1 8 9-12h-6l1-8Z"/>'),value:a=>`${a.interval.toFixed(2)} с`},
crit:{title:'Критический удар',description:'Добавляет 2 процентных пункта к шансу критического удара. Крит наносит двойной урон. Максимум — 100%.',icon:svg('<path d="m12 2 2.4 6.7L21 6l-2.7 6.1L22 16l-7 .4-3 5.6-3-5.6L2 16l3.7-3.9L3 6l6.6 2.7L12 2Z"/>'),value:a=>`${Math.round(a.crit*100)}%`},
move:{title:'Скорость похода',description:'Все группы быстрее добираются до целей и возвращаются в поселения. За уровень — +2% базовой скорости.',icon:svg('<path d="M9 3h7v8l4 3v5a2 2 0 0 1-2 2H5v-6l4-3V3ZM5 17h15M10 8h5M10 11h5"/>'),value:a=>`×${(a.move/.18).toFixed(2)}`}
};
let tooltipButton=null,hold=null,suppressClickUntil=0,tooltipDismiss=null;
const hideUpgradeTooltip=()=>{clearTimeout(tooltipDismiss);$('#upgradeTooltip').hidden=true;if(tooltipButton){tooltipButton.removeAttribute('aria-describedby');tooltipButton.classList.remove('is-held');}tooltipButton=null;};
const showUpgradeTooltip=b=>{if(tooltipButton&&tooltipButton!==b){tooltipButton.removeAttribute('aria-describedby');tooltipButton.classList.remove('is-held');}tooltipButton=b;b.setAttribute('aria-describedby','upgradeTooltip');b.classList.add('is-held');let title,description,before,after,cost,max=false;
if(b.dataset.train){const key=b.dataset.train,info=upgradeInfo[key],current=stats(s),preview=stats({...s,training:{...s.training,[key]:Math.min(upgradeCap[key],s.training[key]+1)}});title=info.title;description=info.description;before=info.value(current);after=info.value(preview);cost=upgradeCost(s,key);max=s.training[key]>=upgradeCap[key];}
else if(b.id==='hire'){title='Новая группа';description='Группа появится в последнем основанном поселении и отправится к ближайшему свободному монстру. Все общие улучшения действуют на неё сразу.';before=String(s.groups.length);after=String(s.groups.length+1);cost=hireCost(s);}
else{title='Новое поселение';description=placing?'Выбери свободный участок планеты. Повторное нажатие на дом отменяет строительство.':'После нажатия выбери место на доступной суше без гор. Группы будут приносить мешки в ближайшее поселение, а оттуда отправляться к ближайшим монстрам.';before=String(s.towns.length);after=String(s.towns.length+1);cost=townCost(s);}
const el=$('#upgradeTooltip');el.innerHTML=`<h3>${title}</h3><p>${description}</p><div class="tooltipstats"><div><small>Сейчас</small><b>${before}</b></div><div><small>${max?'Максимум':'После улучшения'}</small><b>${after}</b></div></div><div class="tooltipprice">${max?'Достигнут максимальный уровень':'Стоимость · ◆ '+fmt(cost)}</div>${!max&&s.gold<cost?'<div class="tooltipnote">Недостаточно монет. Отряд продолжает зарабатывать.</div>':''}`;el.hidden=false;const rect=b.getBoundingClientRect();const width=el.getBoundingClientRect().width;el.style.left=Math.max(14,Math.min(innerWidth-width-14,rect.left+rect.width/2-width/2))+'px';el.style.bottom=(innerHeight-rect.top+16)+'px';};
const dock=$('.dock');dock.addEventListener('pointerdown',e=>{const b=e.target.closest('.upgradeIcon');if(!b)return;suppressClickUntil=0;hideUpgradeTooltip();clearTimeout(hold?.timer);hold={button:b,id:e.pointerId,x:e.clientX,y:e.clientY,shown:false,moved:false};b.setPointerCapture(e.pointerId);hold.timer=setTimeout(()=>{if(!hold||hold.button!==b||hold.moved)return;hold.shown=true;showUpgradeTooltip(b);},450);});
dock.addEventListener('pointermove',e=>{if(!hold||hold.id!==e.pointerId)return;if(Math.hypot(e.clientX-hold.x,e.clientY-hold.y)>12){hold.moved=true;clearTimeout(hold.timer);hideUpgradeTooltip();}});
const releaseHold=e=>{if(!hold||hold.id!==e.pointerId)return;clearTimeout(hold.timer);const rect=hold.button.getBoundingClientRect(),outside=e.clientX<rect.left||e.clientX>rect.right||e.clientY<rect.top||e.clientY>rect.bottom;if(hold.shown||hold.moved||outside||e.type==='pointercancel'){suppressClickUntil=Date.now()+650;e.preventDefault();}if(hold.shown){tooltipDismiss=setTimeout(hideUpgradeTooltip,3500);}else hideUpgradeTooltip();hold=null;};dock.addEventListener('pointerup',releaseHold);dock.addEventListener('pointercancel',releaseHold);
dock.addEventListener('click',e=>{if(Date.now()<suppressClickUntil&&e.detail!==0){e.preventDefault();e.stopImmediatePropagation();return;}hideUpgradeTooltip();},true);
dock.addEventListener('contextmenu',e=>{if(e.target.closest('.upgradeIcon'))e.preventDefault();});dock.addEventListener('focusin',e=>{const b=e.target.closest('.upgradeIcon');if(b?.matches(':focus-visible'))showUpgradeTooltip(b);});dock.addEventListener('focusout',hideUpgradeTooltip);
document.addEventListener('pointerdown',e=>{if(!e.target.closest('.dock'))hideUpgradeTooltip();});document.addEventListener('keydown',e=>{if(e.key==='Escape')hideUpgradeTooltip();});window.addEventListener('resize',hideUpgradeTooltip);window.addEventListener('blur',()=>{clearTimeout(hold?.timer);hold=null;hideUpgradeTooltip();});
const render=()=>{$('#gold').textContent=fmt(s.gold);$('#crowns').textContent=fmt(s.bank);$('#mapnumber').textContent='МИР '+String(s.map).padStart(2,'0');$('#mapname').textContent=names[(s.map-1)%names.length];const total=s.targets.reduce((n,t)=>n+t.floors,0),done=s.targets.reduce((n,t)=>n+t.done,0);$('#progressText').textContent=`${done} / ${total} · ${Math.floor(done/total*100)}%`;$('#progress').style.width=done/total*100+'%';$('#status').textContent=`${s.targets.filter(t=>!t.done).length} врагов · ${s.towns.length} поселений · добыча ×${worldProfit(s.map)}`;$('#next').hidden=!complete(s);$('#groupCount').textContent=`${s.groups.length} ${s.groups.length===1?'группа':'в походе'}`;
if(!$('#training').children.length)$('#training').innerHTML=Object.entries(upgradeInfo).map(([key,info])=>`<button class="upgradeIcon" data-train="${key}" aria-label="${info.title}"><span class="dockicon">${info.icon}</span><small data-level="${key}" class="levelbadge"></small><span data-cost="${key}" class="dockcost"></span></button>`).join('');
for(const [key,info] of Object.entries(upgradeInfo)){const max=s.training[key]>=upgradeCap[key],cost=upgradeCost(s,key),b=$(`[data-train="${key}"]`);$(`[data-level="${key}"]`).textContent=s.training[key];$(`[data-cost="${key}"]`).textContent=max?'MAX':'◆ '+fmt(cost);b.setAttribute('aria-disabled',String(s.gold<cost||max));b.setAttribute('aria-label',`${info.title}, уровень ${s.training[key]}, ${max?'максимум':fmt(cost)+' монет'}`);}
$('#hirePrice').textContent='◆ '+fmt(hireCost(s));$('#hire').setAttribute('aria-disabled',String(s.gold<hireCost(s)));$('#hireLevel').textContent=s.groups.length;$('#townPrice').textContent='◆ '+fmt(townCost(s));$('#settle').setAttribute('aria-disabled',String(!placing&&s.gold<townCost(s)));$('#townLevel').textContent=s.towns.length;$('#settle').classList.toggle('is-placing',placing);$('#maphint').textContent=placing?'Коснись свободной земли · значок дома отменит строительство':'Проведи пальцем, чтобы вращать планету';if(selected)showSelection(selected);if(tooltipButton)showUpgradeTooltip(tooltipButton);};
$('#training').onclick=e=>{const b=e.target.closest('[data-train]');if(!b)return;const key=b.dataset.train,cost=upgradeCost(s,key);if(s.gold<cost||s.training[key]>=upgradeCap[key])return;s.gold-=cost;const previousInterval=stats(s).interval;s.training[key]++;if(key==='attack'){const ratio=stats(s).interval/previousInterval;for(const g of s.groups)if(g.state==='clear')g.cooldown*=ratio;}toast('Улучшение действует на все группы');save();render();};
canvas.addEventListener('wheel',e=>{e.preventDefault();worldRenderer?.zoomBy(Math.exp(-e.deltaY*.001));},{passive:false});
$('#hire').onclick=()=>{const cost=hireCost(s);if(s.gold<cost)return;s.gold-=cost;addGroup(s);toast('Новая группа готова к походу');save();render();};
$('#settle').onclick=()=>{if(!placing&&s.gold<townCost(s))return;placing=!placing;selected=null;$('#selection').hidden=true;render();};
$('#next').onclick=()=>{if(!complete(s))return;loadWorld('next',s);};
const perkNames={level:'Опытные авантюристы',groups:'Большая гильдия',gold:'Золотые трофеи',discount:'Секреты мастерства'};
const perkDescription=k=>k==='level'?`Начальный уровень урона: ${s.perks[k]+1}`:k==='groups'?`Начальных групп: ${s.perks[k]+1}`:k==='discount'?`Скидка на прокачку: ${Math.round(discount(s)*100)}% · далее ${s.perks.discount===0?'10':Math.min(80,Math.round(discount(s)*100)+1)}% · максимум 80%`:`Золото за зачистку: +${s.perks[k]*20}%`;
const prestige=()=>{const gain=crowns(s);open(`<h2>Наследие гильдии</h2><p>В казне <strong class="gold">♛ ${s.bank}</strong>. Новый поход принесёт <strong class="gold">♛ ${gain}</strong>.</p><p>Зачищено мира ${s.map}: <strong>${(worldProgress(s)*100).toFixed(1)}%</strong>. Каждый полный 1% этого мира даёт ♛ ${worldProfit(s.map)}. За полную зачистку — ещё ♛ ${50*worldProfit(s.map)} бонусом, всего ♛ ${150*worldProfit(s.map)}. Короны за прошлые миры сохраняются до престижа. Золото на короны не влияет.</p>${Object.keys(perkNames).map(k=>`<div class="perk"><div>${perkNames[k]}<small>${perkDescription(k)}</small></div><button data-perk="${k}" ${s.bank<perkCost(s,k)||s.perks[k]>=perkCap[k]?'disabled':''}>${s.perks[k]>=perkCap[k]?'Максимум':'♛ '+perkCost(s,k)}</button></div>`).join('')}<p class="danger">Престиж сбросит мир, золото, поселения и группы. Короны и наследие сохранятся. Начальные урон и число групп применятся в новом походе. Скидка и бонус золота действуют сразу.</p><button id="doPrestige" class="primary" ${gain<1?'disabled':''}>Начать заново · получить ♛ ${gain}</button>`);};
$('#prestige').onclick=prestige;$('#modalBody').onclick=e=>{const perk=e.target.closest('[data-perk]');if(perk){const k=perk.dataset.perk,c=perkCost(s,k);if(s.bank<c||s.perks[k]>=perkCap[k])return;s.bank-=c;s.perks[k]++;save();prestige();render();}if(e.target.id==='doPrestige'){const gain=crowns(s);if(gain<1)return;open(`<h2>Начать новый поход?</h2><p>Ты получишь ♛ ${gain}. Весь текущий поход будет сброшен. Постоянные улучшения останутся.</p><button id="confirmPrestige" class="primary">Выполнить престиж</button>`);}if(e.target.id==='confirmPrestige'){const gain=crowns(s);if(gain<1)return;$('#modal').close();loadWorld('prestige',{perks:s.perks,bank:s.bank+gain});}};
const skinNames=['Изумрудные слаймы','Костяной патруль','Гоблины-разбойники','Ночные нетопыри','Паучий выводок','Каменные големы'];
const showSelection=t=>{if(!t)return;$('#selection').hidden=false;const fighter=s.groups.find(g=>g.target===t.id&&g.state==='clear');$('#selection').innerHTML=t.kind==='monster'?`<strong>${skinNames[t.skin||0]}</strong><small>Здоровье: ${fighter?Math.ceil(fighter.hp):health(s)} / ${health(s)} · ${t.done?'Побеждён':fighter?'Идёт бой':t.reserved?'Группа в пути':'Готов к бою'}</small>`:'<strong>Поселение</strong><small>База принимает мешки с добычей. Только здесь зачисляется золото; затем группа идёт к ближайшему свободному монстру.</small>';};
const touches=new Map();let pinchDistance=0,drag=null;
canvas.onpointerdown=e=>{hideUpgradeTooltip();canvas.setPointerCapture(e.pointerId);touches.set(e.pointerId,[e.clientX,e.clientY]);if(touches.size===2){const [a,b]=[...touches.values()];pinchDistance=Math.hypot(a[0]-b[0],a[1]-b[1]);}drag={x:e.clientX,y:e.clientY,lastX:e.clientX,lastY:e.clientY,moved:touches.size>1};};
canvas.onpointermove=e=>{if(!drag)return;if(touches.has(e.pointerId))touches.set(e.pointerId,[e.clientX,e.clientY]);if(touches.size===2){const [a,b]=[...touches.values()],d=Math.hypot(a[0]-b[0],a[1]-b[1]);if(pinchDistance>0)worldRenderer?.zoomBy(d/pinchDistance);pinchDistance=d;drag.moved=true;return;}if(Math.hypot(e.clientX-drag.x,e.clientY-drag.y)>6)drag.moved=true;if(drag.moved)worldRenderer?.rotate(e.clientX-drag.lastX,e.clientY-drag.lastY);drag.lastX=e.clientX;drag.lastY=e.clientY;};
canvas.onpointercancel=e=>{touches.delete(e.pointerId);drag=null;pinchDistance=0;};
canvas.onpointerup=e=>{touches.delete(e.pointerId);if(touches.size){pinchDistance=0;if(drag){const p=[...touches.values()][0];drag.lastX=p[0];drag.lastY=p[1];drag.moved=true;}return;}if(!drag)return;const moved=drag.moved;drag=null;if(moved||!worldRenderer)return;
if(placing){const p=worldRenderer.surfacePoint(e.clientX,e.clientY);if(!p||!worldRenderer.isLand(p)){toast('Выбери проходимую сушу без гор');return;}if([...s.towns,...s.targets].some(t=>distance(p,t.p)<.08/Math.sqrt(mapScale(s.map)))){toast('Нужно немного больше свободного места');return;}const cost=townCost(s);if(s.gold<cost){placing=false;render();return;}loadWorld('town',{...s,gold:s.gold-cost,towns:[...s.towns,{id:'town'+Date.now(),p}]});return;}
selected=worldRenderer.pick(e.clientX,e.clientY);$('#selection').hidden=!selected;if(selected)showSelection(selected);};
const emit=(type,data)=>worldRenderer.event(type,data);
const loop=now=>{
  if(document.hidden)return;
  if(busy){schedule();return;}
  const dt=Math.max(0,Math.min(2,(now-last)/1000));
  last=now;
  time+=dt;
  const steps=Math.ceil(dt/.05);
  for(let i=0;i<steps;i++)tick(s,dt/steps,emit);
  worldRenderer.draw(s,time);
  uiTimer+=dt;
  saveTimer+=dt;
  if(uiTimer>.2){render();uiTimer=0;}
  if(saveTimer>4){save();saveTimer=0;}
  schedule();
};
let frame;
const schedule=()=>{frame=requestAnimationFrame(loop);};
document.addEventListener('visibilitychange',()=>{
  cancelAnimationFrame(frame);
  if(document.hidden){if(s&&!busy)save();}
  else if(s){last=performance.now();schedule();}
});
window.addEventListener('pagehide',()=>{if(s&&!busy)save();});
let old;
try{old=JSON.parse(localStorage.getItem('glubzhe-planet-v2'));}catch{}
await loadWorld('initial',old);
if(s)schedule();
