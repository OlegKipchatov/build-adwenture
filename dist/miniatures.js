import * as T from './vendor/three.module.js';
import {catalog} from './art-lab/models.js';
import {createMonsterRig,animateMonster} from './models-3d.js';

const templates = new Map();
const model = id => {
  if (!templates.has(id)) templates.set(id,catalog.find(m=>m.id===id).make());
  return templates.get(id);
};

// Sample each pose independently because one rig supplies many instances per frame.
const actor = id => {
  const {root,clips}=model(id);
  const pivot=new T.Group();
  pivot.add(root.clone());
  const reset=[], poses={};
  for(const clip of clips){
    const channels=clip.tracks.map(track=>{
      const {nodeName,propertyName,propertyIndex:key}=T.PropertyBinding.parseTrackName(track.name);
      const target=pivot.getObjectByName(nodeName)[propertyName], initial=target[key];
      reset.push(()=>target[key]=initial);
      const curve=track.createInterpolant();
      return t=>target[key]=curve.evaluate(t)[0];
    });
    poses[clip.name]=t=>channels.forEach(write=>write(t%clip.duration));
  }
  return {root:pivot, sample:(name,t)=>{reset.forEach(f=>f());poses[name](t);}};
};

export const heroRig=()=>actor('hero');
export const poseHero=(rig,g,pose,time)=>{
  const t=pose.progress;
  const attack={windup:1.35*t,swing:1.35+.4*t,recovery:1.75+.24999*t};
  if(pose.phase in attack) rig.sample('Attack',attack[pose.phase]);
  else if(['out','return'].includes(g.state)) rig.sample('Run',(g.gait||0)*35*.8/(2*Math.PI));
  else rig.sample('Idle',time);
  rig.root.getObjectByName('Bag').scale.setScalar(g.carried>0?1:0);
};

export const enemyRig=skin=>skin===0?actor('slime'):skin===2?actor('goblin'):createMonsterRig(skin);
export const poseEnemy=(rig,time,fighting,age,death)=>{
  if(!rig.sample)return animateMonster(rig,time,fighting,age,death);
  rig.sample(fighting?'Attack':'Idle',time);
  const recoil=age>=0&&age<.2?Math.sin(age*Math.PI*5):0;
  rig.root.position.z=-.045*recoil;
  rig.root.rotation.set(-.25*recoil,0,T.MathUtils.clamp(death/.4,0,1)*1.2);
  rig.root.scale.setScalar(T.MathUtils.clamp(1-death/.45,0,1));
};

// Bake fixed assemblies once, retaining the palette in vertex colors.
const baked=new Map(), paint=new T.MeshStandardMaterial({vertexColors:true,roughness:.92});
export const sceneryModel=(id,source)=>{
  if(!baked.has(id)){
    const {root}=source??model(id), positions=[],normals=[],colors=[],indices=[];
    root.updateMatrixWorld(true);
    root.traverse(m=>{
      if(!m.isMesh)return;
      const geo=m.geometry.clone().applyMatrix4(m.matrixWorld);
      const start=positions.length/3, count=geo.attributes.position.count;
      positions.push(...geo.attributes.position.array);
      normals.push(...geo.attributes.normal.array);
      for(let i=0;i<count;i++)m.material.color.toArray(colors,colors.length);
      for(let i=0;i<(geo.index?.count??count);i++)indices.push(start+(geo.index?.getX(i)??i));
      geo.dispose();
    });
    const geometry=new T.BufferGeometry();
    for(const [name,data] of Object.entries({position:positions,normal:normals,color:colors}))
      geometry.setAttribute(name,new T.Float32BufferAttribute(data,3));
    geometry.setIndex(indices);
    baked.set(id,geometry);
  }
  return new T.Mesh(baked.get(id),paint);
};

// Cluster nearby vertices within each material for the overview.
export const overviewGeometry=(source,step)=>{
  const geometry=new T.BufferGeometry(), cells=new Map(), positions=[],colors=[],indices=[],remap=[];
  const {position,color}=source.attributes;
  for(let i=0;i<position.count;i++){
    const xyz=[position.getX(i),position.getY(i),position.getZ(i)];
    const rgb=[color.getX(i),color.getY(i),color.getZ(i)];
    const key=[...xyz.map(n=>Math.round(n/step)),...rgb].join(',');
    if(!cells.has(key)){
      cells.set(key,positions.length/3);
      positions.push(...xyz);
      colors.push(...rgb);
    }
    remap.push(cells.get(key));
  }
  const seen=new Set(),src=source.index.array;
  for(let i=0;i<src.length;i+=3){
    const a=remap[src[i]],b=remap[src[i+1]],c=remap[src[i+2]];
    if(a===b||a===c||b===c)continue;
    const key=[a,b,c].sort().join(',');
    if(seen.has(key))continue;
    seen.add(key);
    indices.push(a,b,c);
  }
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
};

// Combine rigid pieces in the local coordinates of each animated joint.
export const compactRig=(rig,key)=>{
  const joints=[];
  rig.root.traverse(node=>{if(node.isGroup)joints.push(node);});
  joints.forEach((joint,i)=>{
    const parts=joint.children.filter(m=>m.isMesh);
    if(parts.length<2)return;
    const root=new T.Group();
    root.add(...parts);
    joint.add(sceneryModel(key+'-joint-'+i,{root}));
  });
  return rig;
};
