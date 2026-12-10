import * as THREE from '../vendor/three.module.js';
const palette={wood:0x8c633d,oak:0xbc925e,bark:0x624a35,leaf:0x6f925e,leafLight:0x91aa70,pine:0x446b52,stone:0xaba99a,stoneDark:0x7d8479,cream:0xe3d3ad,cloth:0x668271,leather:0x865d3e,skin:0xe3b98e,metal:0xaab8ad,brass:0xbd9a57,dark:0x303b32,roof:0xa46e52};
const materials=new Map();
const mat=(name,color=palette[name])=>{if(!materials.has(name))materials.set(name,new THREE.MeshStandardMaterial({color,roughness:name==='metal'?.5:.92,metalness:name==='metal'?.45:name==='brass'?.25:0}));return materials.get(name);};
const rounded=(x=1,y=1,z=1,r=.08)=>{
  const geo=new THREE.BoxGeometry(x,y,z,4,4,4),p=geo.attributes.position,n=geo.attributes.normal,v=new THREE.Vector3(),c=new THREE.Vector3(),d=new THREE.Vector3();
  for(let i=0;i<p.count;i++){v.fromBufferAttribute(p,i);c.set(THREE.MathUtils.clamp(v.x,-x/2+r,x/2-r),THREE.MathUtils.clamp(v.y,-y/2+r,y/2-r),THREE.MathUtils.clamp(v.z,-z/2+r,z/2-r));d.copy(v).sub(c).normalize();v.copy(c).addScaledVector(d,r);p.setXYZ(i,v.x,v.y,v.z);n.setXYZ(i,d.x,d.y,d.z);}return geo;
};
const root=name=>{const g=new THREE.Group();g.name=name;return g;};
const part=(parent,geometry,material,p=[0,0,0],rotation=[0,0,0])=>{const mesh=new THREE.Mesh(geometry,typeof material==='string'?mat(material):material);mesh.position.set(...p);mesh.rotation.set(...rotation);mesh.castShadow=true;mesh.receiveShadow=true;parent.add(mesh);return mesh;};
const box=(g,color,p,size,r=.025,rot=[0,0,0])=>part(g,rounded(...size,r),color,p,rot);
const orb=(g,color,p,size,segments=16)=>{const mesh=part(g,new THREE.SphereGeometry(1,segments,10),color,p);mesh.scale.set(...size);return mesh;};
const lathe=(g,color,profile,p=[0,0,0],segments=24)=>part(g,new THREE.LatheGeometry(profile.map(([r,y])=>new THREE.Vector2(r,y)),segments),color,p);
const limb=(g,name,p)=>{const j=root(name);j.position.set(...p);g.add(j);return j;};
const rod=(g,color,a,b,r1=.025,r2=r1)=>{const from=new THREE.Vector3(...a),to=new THREE.Vector3(...b),v=to.clone().sub(from),mesh=part(g,new THREE.CylinderGeometry(r2,r1,v.length(),10),color,from.clone().add(to).multiplyScalar(.5).toArray());mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),v.normalize());return mesh;};
const face=(g,y,z,spacing=.07)=>{for(const s of [-1,1]){orb(g,'dark',[s*spacing,y,z],[.025,.032,.013],10);orb(g,'cream',[s*spacing-.006,y+.009,z+.012],[.007,.008,.004],8);}};
const fit=(g,height)=>{g.updateMatrixWorld(true);const bounds=new THREE.Box3().setFromObject(g),size=bounds.getSize(new THREE.Vector3()),scale=height/size.y;g.scale.setScalar(scale);g.position.y=-bounds.min.y*scale;g.userData.worldHeight=height;return g;};
const track=(name,times,values)=>new THREE.NumberKeyframeTrack(name,times,values);
export const makeHero=()=>{
  const g=root('Adventurer'),torso=limb(g,'Torso',[0,.75,0]);
  lathe(torso,'cloth',[[.21,-.19],[.24,-.1],[.22,.16],[.16,.27],[.11,.29]]);
  lathe(torso,'cream',[[.12,.25],[.16,.28],[.15,.32],[.1,.34]]);
  lathe(torso,'leather',[[.225,-.12],[.23,-.1],[.225,-.05],[.22,-.04]]);
  box(torso,'brass',[0,-.078,.225],[.09,.075,.025],.012);
  box(torso,'leather',[-.08,.12,.19],[.055,.33,.025],.01,[0,0,-.45]);
  const cape=limb(torso,'Cape',[0,.23,-.11]);lathe(cape,'cloth',[[.25,-.4],[.23,-.31],[.15,-.08],[.09,0]], [0,0,-.04]);cape.scale.z=.35;
  const head=limb(torso,'Head',[0,.48,0]);orb(head,'skin',[0,0,0],[.19,.205,.17]);
  lathe(head,'oak',[[.16,.02],[.2,.06],[.19,.17],[.13,.23],[0,.25]]);
  box(head,'leather',[0,.035,.16],[.38,.05,.04],.018);face(head,-.015,.157,.075);orb(head,'skin',[0,-.035,.175],[.04,.045,.04]);
  const right=limb(torso,'SwordArm',[.26,.2,0]),left=limb(torso,'LeftArm',[-.26,.2,0]);
  for(const [arm,sign] of [[right,1],[left,-1]]){orb(arm,'cloth',[sign*.015,-.1,0],[.085,.15,.085]);orb(arm,'leather',[sign*.025,-.235,.015],[.075,.075,.075]);}
  const sword=limb(right,'Sword',[.025,-.24,.02]);rod(sword,'leather',[0,0,0],[0,.15,0],.025);box(sword,'brass',[0,.15,0],[.22,.045,.07],.015);box(sword,'metal',[0,.35,0],[.072,.36,.025],.01);part(sword,new THREE.ConeGeometry(.041,.1,4),'metal',[0,.58,0],[0,Math.PI/4,0]);sword.rotation.x=.25;
  const legs=[];for(const sign of [-1,1]){const leg=limb(g,sign<0?'LeftLeg':'RightLeg',[sign*.11,.58,0]);orb(leg,'cream',[0,-.09,0],[.085,.105,.085]);const knee=limb(leg,sign<0?'LeftKnee':'RightKnee',[0,-.19,0]);orb(knee,'cream',[0,-.075,0],[.075,.105,.075]);box(knee,'leather',[0,-.17,.055],[.17,.14,.27],.045);box(knee,'brass',[0,-.095,.1],[.1,.035,.025],.008);legs.push(leg);}
  const bag=limb(torso,'Bag',[-.25,-.04,-.11]);orb(bag,'oak',[0,-.05,0],[.15,.18,.12]);lathe(bag,'leather',[[.07,.08],[.06,.14],[.085,.17]]);rod(bag,'cream',[-.09,.08,.08],[.09,.08,.08],.012);bag.visible=true;
  fit(g,.37);
  const clips=[new THREE.AnimationClip('Idle',2,[track('Torso.position[y]',[0,1,2],[.75,.765,.75])]),new THREE.AnimationClip('Run',.8,[track('LeftKnee.rotation[x]',[0,.2,.4,.6,.8],[.05,.55,.05,.1,.05]),track('RightKnee.rotation[x]',[0,.2,.4,.6,.8],[.05,.1,.05,.55,.05]),track('SwordArm.rotation[x]',[0,.2,.4,.6,.8],[0,.2,0,-.2,0]),track('LeftLeg.rotation[x]',[0,.2,.4,.6,.8],[0,.6,0,-.6,0]),track('RightLeg.rotation[x]',[0,.2,.4,.6,.8],[0,-.6,0,.6,0]),track('LeftArm.rotation[x]',[0,.2,.4,.6,.8],[0,-.5,0,.5,0]),track('Torso.position[y]',[0,.2,.4,.6,.8],[.75,.79,.75,.79,.75]),track('Bag.rotation[z]',[0,.2,.4,.6,.8],[0,.15,0,-.15,0]),track('Cape.rotation[x]',[0,.4,.8],[.08,.25,.08])]),new THREE.AnimationClip('Attack',2,[track('LeftLeg.rotation[x]',[0,1.35,1.75,2],[0,-.1,.12,0]),track('Torso.position[z]',[0,1.35,1.75,2],[0,-.02,.06,0]),track('SwordArm.rotation[x]',[0,1.35,1.75,2],[-.2,-2.3,-.55,-.2]),track('Sword.rotation[x]',[0,1.35,1.75,2],[.25,1.35,1.8,.25]),track('Torso.rotation[y]',[0,1.35,1.75,2],[0,-.22,.28,0])])];return{root:g,clips};
};
export const makeSlime=()=>{
  const g=root('MossSlime'),body=limb(g,'Body',[0,0,0]);lathe(body,'leaf',[[0,0],[.27,.015],[.35,.09],[.34,.2],[.25,.36],[.12,.44],[0,.45]], [0,0,0],20);face(body,.23,.29,.12);
  for(const sign of [-1,1])orb(body,'leafLight',[sign*.2,.12,.25],[.065,.025,.02]);orb(body,'leafLight',[-.09,.38,.04],[.1,.035,.07]);rod(body,'bark',[.03,.42,0],[.07,.56,.01],.015);orb(body,'leafLight',[.16,.53,.01],[.12,.03,.055]);fit(g,.25);
  return{root:g,clips:[new THREE.AnimationClip('Idle',2,[track('Body.scale[y]',[0,1,2],[1,.93,1]),track('Body.scale[x]',[0,1,2],[1,1.04,1])]),new THREE.AnimationClip('Attack',1,[track('Body.rotation[x]',[0,.4,.65,1],[0,-.2,.32,0])])]};
};
export const makeGoblin=()=>{
  const g=root('WoodlandGoblin'),body=limb(g,'Body',[0,.5,0]);lathe(body,'leather',[[.18,-.12],[.22,-.03],[.18,.2],[.12,.25]]);orb(body,'leaf',[0,.42,0],[.24,.22,.19]);orb(body,'leafLight',[0,.35,.17],[.13,.08,.08]);face(body,.43,.175,.1);
  for(const sign of [-1,1]){orb(body,'leaf',[sign*.25,.45,0],[.14,.055,.08]);box(g,'bark',[sign*.12,.12,.025],[.17,.24,.22],.05);const arm=limb(body,sign<0?'LeftArm':'RightArm',[sign*.23,.17,0]);orb(arm,'leaf',[0,-.12,0],[.07,.17,.07]);}
  rod(body,'wood',[.3,-.12,.02],[.3,.33,.15],.04);orb(body,'bark',[.3,.37,.15],[.09,.14,.08]);box(body,'cream',[0,-.025,.2],[.1,.07,.03],.014);fit(g,.34);
  return{root:g,clips:[new THREE.AnimationClip('Idle',2,[track('Body.position[y]',[0,1,2],[.5,.515,.5])]),new THREE.AnimationClip('Attack',1.5,[track('Body.rotation[x]',[0,.8,1.1,1.5],[0,-.2,.35,0])])]};
};
export const makeTree=broadleaf=>{
  const g=root(broadleaf?'OakTree':'FirTree');lathe(g,'bark',[[.1,0],[.065,.12],[.048,.45],[.025,.75],[.008,1.05]]);
  if(broadleaf){for(const [x,y,z,s] of [[-.19,.76,.02,.28],[.18,.88,-.02,.29],[0,1.08,.02,.3],[-.03,.91,.2,.24],[.14,1.12,-.12,.22]]){rod(g,'bark',[0,.46,0],[x,y,z],.024,.012);orb(g,y>1?'leafLight':'leaf',[x,y,z],[s,s*.88,s*.86],12);}}
  else for(let i=0;i<5;i++){const y=.42+i*.15,r=.34-i*.054;lathe(g,i%2?'pine':'leaf',[[0,y-.04],[r*.9,y],[r,y+.07],[r*.65,y+.14],[.02,y+.32],[0,y+.34]],[Math.sin(i)*.025,0,0],14);}
  for(let i=0;i<4;i++){const a=i*Math.PI/2;rod(g,'bark',[0,.1,0],[Math.cos(a)*.14,.01,Math.sin(a)*.14],.03,.012);}fit(g,.372);return{root:g,clips:[]};
};
export const makeBush=()=>{const g=root('MeadowBush');for(const [x,y,z,r] of [[-.13,.12,0,.14],[.11,.16,.01,.17],[0,.23,-.06,.16],[.02,.11,.14,.11]]){rod(g,'bark',[0,.015,0],[x,y,z],.015);orb(g,y>.15?'leafLight':'leaf',[x,y,z],[r,r*.8,r*.9],12);}for(let i=0;i<7;i++){const a=i*2.39;orb(g,'cream',[Math.cos(a)*.12,.23+(i%3)*.035,Math.sin(a)*.12],[.018,.018,.018],8);}fit(g,.14);return{root:g,clips:[]};};
export const makeRocks=()=>{
  const g=root('RiverStones');for(const [i,x,y,z,s] of [[0,0,.18,0,.25],[1,.25,.08,.1,.13],[2,-.2,.08,.11,.12],[3,.08,.07,-.2,.13]]){const geo=new THREE.SphereGeometry(1,12,8),p=geo.attributes.position;for(let j=0;j<p.count;j++){const v=new THREE.Vector3().fromBufferAttribute(p,j),k=1+.07*Math.sin(v.x*7+v.y*5+i)*Math.cos(v.z*6);v.multiplyScalar(k);p.setXYZ(j,v.x,v.y,v.z);}geo.computeVertexNormals();const mesh=part(g,geo,i%2?'stoneDark':'stone',[x,y,z]);mesh.scale.set(s,s*.8,s*.85);mesh.rotation.set(.1*i,.6*i,.1);}
  orb(g,'leaf',[-.07,.32,.04],[.13,.025,.09],12);fit(g,.19);return{root:g,clips:[]};
};
export const makeCottage=()=>{
  const g=root('OakCottage');for(let i=0;i<10;i++){const a=i*Math.PI/5;box(g,i%2?'stoneDark':'stone',[Math.cos(a)*.37,.07,Math.sin(a)*.28],[.22,.13,.18],.035,[0,-a,0]);}
  box(g,'cream',[0,.36,0],[.7,.58,.54],.06);
  for(const x of [-.32,.32])for(const z of [-.255,.255])box(g,'wood',[x,.37,z],[.07,.59,.07],.018);
  for(const y of [.12,.62])box(g,'wood',[0,y,.275],[.7,.06,.05],.014);
  box(g,'wood',[0,.32,.29],[.19,.38,.035],.02);for(let i=0;i<3;i++)box(g,'oak',[(i-1)*.052,.31,.313],[.045,.33,.012],.006);orb(g,'brass',[.057,.31,.327],[.013,.013,.012],8);
  for(const x of [-.23,.23]){box(g,'bark',[x,.46,.288],[.14,.17,.025],.018);box(g,'brass',[x,.46,.305],[.1,.13,.016],.008);box(g,'wood',[x,.46,.32],[.015,.14,.012],.004);box(g,'wood',[x,.46,.32],[.11,.015,.012],.004);}
  const roofMat=mat('roof');
  for(const sign of [-1,1]){const roof=box(g,roofMat,[sign*.22,.77,0],[.55,.09,.75],.025,[0,0,-sign*.55]);for(let row=0;row<3;row++)for(let col=0;col<4;col++)box(roof,row%2?'roof':'wood',[(row-1)*.16,.05,(col-1.5)*.17],[.18,.035,.165],.012);}
  box(g,'stone',[.22,.87,-.13],[.12,.36,.13],.023);box(g,'stoneDark',[.22,1.055,-.13],[.15,.035,.16],.012);box(g,'wood',[0,.15,.42],[.25,.045,.2],.012);fit(g,.49);return{root:g,clips:[]};
};
export const catalog=[{id:'hero',name:'Авантюрист',make:makeHero},{id:'goblin',name:'Лесной гоблин',make:makeGoblin},{id:'slime',name:'Моховой слизень',make:makeSlime},{id:'oak',name:'Лиственное дерево',make:()=>makeTree(true)},{id:'fir',name:'Хвойное дерево',make:()=>makeTree(false)},{id:'bush',name:'Луговой куст',make:makeBush},{id:'rocks',name:'Речные валуны',make:makeRocks},{id:'cottage',name:'Дубовый домик',make:makeCottage}];
