import assert from 'node:assert/strict';
import * as T from '../dist/vendor/three.module.js';
import {createView,level,surfaceChunks,partition} from '../dist/visibility.js';
import {monitor,combineRibbons} from '../dist/render-policy.js';
import {compactRig,heroRig,poseHero,enemyRig,poseEnemy} from '../dist/miniatures.js';
const cam=new T.PerspectiveCamera(35,1,.05,100);
cam.position.z=20;
cam.updateMatrixWorld();
const globe=new T.Group(),view=createView();
const update=()=>{globe.updateMatrixWorld();view.update(cam,globe,5,800);};
update();
const point=(x,z)=>new T.Vector3(x,0,z);
assert(view.visible(point(0,5),.2));
assert(!view.visible(point(0,-5),.2));
assert(view.visible(point(5,0),.3));
assert(!view.visible(point(20,0),1));
assert.deepEqual([110,50,21,5,1].map(n=>level(n)),[0,1,2,3,4]);
assert.equal(level(41,2),2);
assert.equal(level(39,1),1);
const geom=new T.SphereGeometry(5,64,32),compact=surfaceChunks(geom);
const total=geom.index.count;
assert(compact(view)<total);
globe.rotation.y=Math.PI;update();
assert(view.visible(point(0,-5),.1));
assert(!view.visible(point(0,5),.1));
assert(compact(view)>0);
assert.equal(compact({visible:()=>true}),total);
const sample=monitor();
let q=1;
for(let i=1;i<100;i++)q=sample(i*50,q).q;
assert.equal(q,0);
for(let i=1;i<800;i++)q=sample(5000+i*16,q).q;
assert.equal(q,1);
for(const n of [180,1800]){
  const list=Array.from({length:n},(_,i)=>({center:point(0,i%2?5:-5),radius:.3}));
  const cells=partition(list);
  assert.equal(cells.filter(c=>view.visible(c.center,c.radius)).flatMap(c=>c.items).length,n/2);
}
const hero=compactRig(heroRig(),'hero');
for(const phase of ['ready','windup','swing','recovery']){
  poseHero(hero,{state:'return',gait:.2,carried:1},{phase,progress:.6},1);
  assert.equal(hero.root.getObjectByName('Bag').scale.x,1);
}
for(let i=0;i<6;i++){
  const rig=compactRig(enemyRig(i),'skin'+i);
  poseEnemy(rig,2,true,.1,-1);
  rig.root.updateMatrixWorld();
  rig.root.traverse(m=>assert(m.matrixWorld.elements.every(Number.isFinite)));
}
const planes=[0,0,1].map(renderOrder=>Object.assign(new T.Mesh(new T.PlaneGeometry()),{renderOrder}));
const combined=combineRibbons(planes);
assert.equal(combined.length,2);
assert.equal(combined[0].geometry.index.count,12);
console.log('Visibility, LOD, chunks, quality, rigs and ribbons OK');
import {createRoadMeshes} from '../dist/roads-3d.js';
const pts=Array.from({length:80},(_,i)=>[Math.cos(i*.001),0,Math.sin(i*.001)]);
const [road]=createRoadMeshes([{kind:'stone',points:pts}],1,5,new T.SphereGeometry(5,256,192));
assert(road.geometry.index.count<79*24/2);
assert(road.geometry.attributes.position.array.every(Number.isFinite));
