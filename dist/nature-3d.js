import * as THREE from './vendor/three.module.js';
import { worldRivers } from './landscape.js';
import { terrainSurface } from './roads-3d.js';
const unit=p=>{const n=Math.hypot(...p);return p.map(v=>v/n);};
export const createRiverMeshes=(seed,radius)=>{
  const meshes=[];
  for(const river of worldRivers(seed).edges){
    const vertices=[],normals=[],indices=[];
    for(let i=0;i<river.points.length;i++){
      const {p,level}=river.points[i],next=river.points[Math.min(i+1,river.points.length-1)].p,prev=river.points[Math.max(0,i-1)].p;
      const side=new THREE.Vector3().crossVectors(new THREE.Vector3(...p),new THREE.Vector3(...next).sub(new THREE.Vector3(...prev))).normalize();
      for(const sign of [-1,1]){const q=new THREE.Vector3(...p).addScaledVector(side,river.width*sign).normalize();vertices.push(...q.clone().multiplyScalar(radius+Math.max(-.021,level)+.001).toArray());normals.push(...q.toArray());}
      if(i){const k=i*2;indices.push(k-2,k-1,k,k-1,k+1,k);}
    }
    const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));geo.setAttribute('normal',new THREE.Float32BufferAttribute(normals,3));geo.setIndex(indices);
    const material=new THREE.MeshStandardMaterial({color:0x528f91,roughness:.27,metalness:.1,side:THREE.DoubleSide}),mesh=new THREE.Mesh(geo,material);mesh.userData.ownedGeometry=true;mesh.userData.ownedMaterial=true;meshes.push(mesh);
  }
  return meshes;
};
export const createFieldMeshes=(fields,terrainGeometry)=>fields.map(field=>{
  const vertices=[],normals=[],uv=[],indices=[],steps=12;
  for(let y=0;y<=steps;y++)for(let x=0;x<=steps;x++){
    const u=x/steps,v=y/steps,jitter=Math.sin((u+v)*18+field.rotation)*.001;
    const p=unit(field.center.map((n,j)=>n+field.axis[j]*((u-.5)*field.width+jitter)+field.side[j]*(v-.5)*field.height));
    const r=terrainSurface(p,terrainGeometry);vertices.push(...p.map(n=>n*(r+.0018)));normals.push(...p);uv.push(u,v);
    if(x<steps&&y<steps){const a=y*(steps+1)+x,b=a+steps+1;indices.push(a,b,a+1,a+1,b,b+1);}
  }
  const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));geo.setAttribute('normal',new THREE.Float32BufferAttribute(normals,3));geo.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));geo.setIndex(indices);
  const material=new THREE.MeshStandardMaterial({color:{tilled:0x987b50,crop:0xb6b46a,fallow:0x82965d}[field.kind],roughness:1,side:THREE.DoubleSide,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1});
  material.onBeforeCompile=shader=>{
    shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nvarying vec2 fieldUv;').replace('#include <begin_vertex>','#include <begin_vertex>\nfieldUv=uv;');
    shader.fragmentShader=shader.fragmentShader.replace('#include <common>','#include <common>\nvarying vec2 fieldUv;').replace('#include <color_fragment>',`#include <color_fragment>
      float furrow=.5+.5*sin(fieldUv.x*100.0+sin(fieldUv.y*7.0)*.25);
      diffuseColor.rgb*=.87+.2*furrow;
    `);
  };material.customProgramCacheKey=()=>`field-${field.kind}`;
  const mesh=new THREE.Mesh(geo,material);mesh.receiveShadow=true;mesh.renderOrder=1;mesh.userData.ownedGeometry=true;mesh.userData.ownedMaterial=true;return mesh;
});
