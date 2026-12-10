import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { catalog } from '../dist/art-lab/models.js';
const expected={hero:.37,goblin:.34,slime:.25,oak:.372,fir:.372,bush:.14,rocks:.19,cottage:.49};
for(const entry of catalog){
  const model=entry.make();model.root.updateMatrixWorld(true);const bounds=new THREE.Box3().setFromObject(model.root),size=bounds.getSize(new THREE.Vector3());assert(Math.abs(size.y-expected[entry.id])<1e-5);assert(Math.abs(bounds.min.y)<1e-5);
  let triangles=0;model.root.traverse(node=>{if(!node.isMesh)return;assert(node.geometry.attributes.normal);for(const n of node.geometry.attributes.position.array)assert(Number.isFinite(n));triangles+=(node.geometry.index?.count||node.geometry.attributes.position.count)/3;});assert(triangles<(entry.id==='cottage'?13000:7500));
  const file=await readFile(new URL('../dist/art-lab/assets/'+entry.id+'.glb',import.meta.url));assert.equal(file.readUInt32LE(0),0x46546c67);assert.equal(file.readUInt32LE(4),2);assert.equal(file.readUInt32LE(8),file.byteLength);
  const buffer=file.buffer.slice(file.byteOffset,file.byteOffset+file.byteLength),gltf=await new GLTFLoader().parseAsync(buffer,'');assert.equal(gltf.animations.length,model.clips.length);
  const mixer=new THREE.AnimationMixer(gltf.scene);for(const clip of gltf.animations){assert(clip.tracks.length>0);assert(clip.validate());const action=mixer.clipAction(clip).play();mixer.update(clip.duration*.6);action.stop();}
  if(entry.id==='hero')assert.deepEqual(gltf.animations.map(c=>c.name),['Idle','Run','Attack']);
  console.log({model:entry.id,triangles,bytes:file.byteLength,clips:gltf.animations.map(c=>c.name)});
}
