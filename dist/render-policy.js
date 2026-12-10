import * as T from './vendor/three.module.js';
import {level,partition} from './visibility.js';
import {overviewGeometry} from './miniatures.js';

export const profiles=[
  {ratio:1,shadow:512,detail:.4},
  {ratio:1.5,shadow:1024,detail:.7},
  {ratio:2,shadow:2048,detail:1}
];
export const monitor=()=>{
  let last=0,start=0,n=0,slow=0,fast=0,fps=0;
  return (time,q)=>{
    if(!last||time-last>1500){start=time;n=slow=fast=0;}
    last=time;
    n++;
    if(time-start>1500){
      fps=Math.round(1000*n/(time-start));
      slow=fps<45?slow+1:0;
      fast=fps>=57?fast+1:0;
      if(slow>=2&&q>0){q--;slow=fast=0;}
      if(fast>=6&&q<2){q++;slow=fast=0;}
      n=0;start=time;
    }
    return {fps,q};
  };
};

export const upload=(mesh,count)=>{
  mesh.count=count;
  mesh.visible=count>0;
  if(!count)return;
  for(const attr of [mesh.instanceMatrix,mesh.instanceColor]){
    if(!attr)continue;
    attr.clearUpdateRanges();
    attr.addUpdateRange(0,count*attr.itemSize);
    attr.needsUpdate=true;
  }
};

export const population=(items,geometry,material,step,shadow,debug)=>{
  if(!geometry.boundingSphere)geometry.computeBoundingSphere();
  for(const item of items){
    const sphere=geometry.boundingSphere.clone().applyMatrix4(item.transform);
    item.center=sphere.center;
    item.radius=sphere.radius;
  }
  const cells=partition(items);
  const levels=step?[geometry,...[.5,1.05,1.55].map(scale=>overviewGeometry(geometry,step*scale))]:[geometry];
  const meshes=levels.map((geo,i)=>{
    const mesh=new T.InstancedMesh(geo,material,items.length);
    mesh.frustumCulled=false;
    mesh.receiveShadow=true;
    mesh.userData.ownedGeometry=i>0;
    if(debug){
      mesh.material=new T.MeshBasicMaterial({color:[0xf78e78,0xecc767,0x68c698,0x799ce0][i]});
      mesh.userData.ownedMaterial=true;
    }
    return mesh;
  });
  const update=(view,q)=>{
    for(const mesh of meshes)mesh.count=0;
    for(const cell of cells){
      if(!view.visible(cell.center,cell.radius))continue;
      for(const item of cell.items){
        if(!view.visible(item.center,item.radius))continue;
        const px=view.pixels(item.center,item.radius*2);
        item.lod=level(px,item.lod);
        if(item.lod===4||(!step&&px*profiles[q].detail<3))continue;
        const mesh=meshes[step?item.lod:0];
        mesh.setMatrixAt(mesh.count++,item.transform);
      }
    }
    let count=0;
    meshes.forEach((mesh,i)=>{
      mesh.castShadow=shadow&&q>0&&i<q+1;
      upload(mesh,mesh.count);
      count+=mesh.count;
    });
    return count;
  };
  return {meshes,update,cells,total:items.length};
};

// Adjacent ribbons retain their own UVs and index boundaries.
export const combineRibbons=meshes=>{
  const groups=new Map();
  for(const mesh of meshes){
    if(!groups.has(mesh.renderOrder))groups.set(mesh.renderOrder,[]);
    groups.get(mesh.renderOrder).push(mesh);
  }
  const combined=[];
  for(const group of groups.values()){
    const first=group[0], geometry=new T.BufferGeometry();
    const length=group.reduce((n,m)=>n+m.geometry.attributes.position.count,0);
    for(const [name,attr] of Object.entries(first.geometry.attributes)){
      const buffer=new Float32Array(length*attr.itemSize);
      let offset=0;
      for(const m of group){
        const src=m.geometry.attributes[name].array;
        buffer.set(src,offset);
        offset+=src.length;
      }
      geometry.setAttribute(name,new T.BufferAttribute(buffer,attr.itemSize));
    }
    const ids=[];
    let base=0;
    for(const mesh of group){
      for(const i of mesh.geometry.index.array)ids.push(i+base);
      base+=mesh.geometry.attributes.position.count;
      mesh.geometry.dispose();
      if(mesh!==first)mesh.material.dispose();
    }
    geometry.setIndex(ids);
    first.geometry=geometry;
    combined.push(first);
  }
  return combined;
};

// A shared phase uniform lets the GPU animate entire batches without moving roots.
export const breeze=(material,clock,water=false)=>{
  const result=material.clone();
  result.customProgramCacheKey=()=>water?'pond-ripple-v1':'tree-breeze-v1';
  result.onBeforeCompile=shader=>{
    shader.uniforms.uWorldTime=clock;
    if(water){
      shader.vertexShader='varying vec3 vPond;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvPond=position;');
      shader.fragmentShader='varying vec3 vPond; uniform float uWorldTime;\n'+shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
        float wave=sin(vPond.x*23.+vPond.y*41.+vPond.z*17.+uWorldTime*1.6);
        diffuseColor.rgb*=1.+.024*wave;`);
    }else{
      shader.vertexShader='uniform float uWorldTime;\n'+shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
        float sway=sin(uWorldTime*1.7+instanceMatrix[3].x*5.+instanceMatrix[3].y*2.);
        transformed.x+=.035*sway*position.y*position.y;`);
    }
  };
  return result;
};

export const contactBatch=capacity=>{
  const geometry=new T.CircleGeometry(1,12);
  geometry.rotateX(-Math.PI/2);
  const material=new T.ShaderMaterial({
    transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-2,
    vertexShader:`varying vec2 vGround;
    void main(){vGround=position.xz;gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec2 vGround;
    void main(){gl_FragColor=vec4(.07,.1,.08,.37*(1.-smoothstep(.0,1.,length(vGround))));}`
  });
  const mesh=new T.InstancedMesh(geometry,material,capacity);
  mesh.frustumCulled=false;
  mesh.renderOrder=5;
  mesh.userData.ownedGeometry=mesh.userData.ownedMaterial=true;
  return mesh;
};
