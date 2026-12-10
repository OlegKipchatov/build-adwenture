import { mkdir,writeFile } from 'node:fs/promises';
import * as THREE from 'three';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import { catalog } from '../dist/art-lab/models.js';
class BlobReader{
  readAsArrayBuffer=blob=>{blob.arrayBuffer().then(result=>{this.result=result;this.onloadend?.();});};
  readAsDataURL=blob=>{blob.arrayBuffer().then(result=>{this.result='data:'+blob.type+';base64,'+Buffer.from(result).toString('base64');this.onloadend?.();});};
}
globalThis.FileReader=BlobReader;
const convertClips=(root,clips)=>clips.map(clip=>{
  const groups=new Map();
  for(const track of clip.tracks){const match=track.name.match(/^(.+)\.(rotation|position|scale)\[([xyz])\]$/);if(!match)continue;const [,name,property,axis]=match,key=name+'.'+property;if(!groups.has(key))groups.set(key,{name,property,tracks:[]});groups.get(key).tracks.push({track,axis:'xyz'.indexOf(axis)});}
  const tracks=[];
  for(const group of groups.values()){
    const node=root.getObjectByName(group.name),times=[...new Set(group.tracks.flatMap(({track})=>[...track.times]))].sort((a,b)=>a-b),values=[];
    for(const time of times){const data=node[group.property].toArray().slice(0,3);for(const {track,axis} of group.tracks)data[axis]=track.createInterpolant().evaluate(time)[0];if(group.property==='rotation')values.push(...new THREE.Quaternion().setFromEuler(new THREE.Euler(...data)).toArray());else values.push(...data);}
    tracks.push(group.property==='rotation'?new THREE.QuaternionKeyframeTrack(group.name+'.quaternion',times,values):new THREE.VectorKeyframeTrack(group.name+'.'+group.property,times,values));
  }
  return new THREE.AnimationClip(clip.name,clip.duration,tracks);
});
const destination=new URL('../dist/art-lab/assets/',import.meta.url);await mkdir(destination,{recursive:true});const manifest=[];
for(const entry of catalog){
  const model=entry.make();model.root.updateMatrixWorld(true);const animations=convertClips(model.root,model.clips),exporter=new GLTFExporter();
  const binary=await exporter.parseAsync(model.root,{binary:true,animations,onlyVisible:false});await writeFile(new URL(entry.id+'.glb',destination),Buffer.from(binary));
  let triangles=0,meshes=0;model.root.traverse(node=>{if(node.isMesh){meshes++;triangles+=(node.geometry.index?.count||node.geometry.attributes.position.count)/3;}});
  manifest.push({id:entry.id,name:entry.name,height:model.root.userData.worldHeight,triangles,meshes,animations:animations.map(c=>c.name),bytes:binary.byteLength});
}
await writeFile(new URL('manifest.json',destination),JSON.stringify(manifest,null,2));console.log(JSON.stringify(manifest));
