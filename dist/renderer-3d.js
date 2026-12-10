import {createView,level,partition,surfaceChunks} from './visibility.js';
import {contactBatch,breeze,combineRibbons,monitor,profiles,population,upload} from './render-policy.js';
import {compactRig,overviewGeometry,heroRig,poseHero,enemyRig,poseEnemy,sceneryModel} from './miniatures.js';
import { biomeAt,generateFields } from './ecology.js';
import { createRiverMeshes,createFieldMeshes } from './nature-3d.js';
import { createRoadMeshes } from './roads-3d.js';
import { generateRoads, generateVegetation } from './scenery.js';
import { terrainHeight, terrainType, mountainInfluence, isWalkable, SEA_LEVEL, TREE_SCALE } from './terrain.js';
import { canTraverse, isNavigable } from './navigation.js';
export { terrainHeight } from './terrain.js';
import * as THREE from './vendor/three.module.js';
import { attackPose, mapScale, unit, worldKey } from './engine.js';
import { createRigBatch, sharedGeometry, modelMaterial } from './models-3d.js';

const UP = new THREE.Vector3(0, 1, 0), WHITE = new THREE.Color(1, 1, 1);
const BASE_RADIUS = 5;

const point = p => new THREE.Vector3(...p);
const clamp = (v, min, max) => Math.min(max, Math.max(min, v));

export const createPlanetRenderer = (canvas, overlay) => {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(35, 1, .05, 1000);
  const globe = new THREE.Group(); scene.add(globe);
  const hemisphere = new THREE.HemisphereLight(0xc8e1e9, 0x374b31, 2.2); scene.add(hemisphere);
  const sun = new THREE.DirectionalLight(0xffebc6, 3.1); sun.position.set(-7, 11, 12); sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024); sun.shadow.bias = -.0005; sun.shadow.normalBias = .018; scene.add(sun);
  const rim = new THREE.DirectionalLight(0x9abcca, .9); rim.position.set(6, -2, -8); scene.add(rim);
  const raycaster = new THREE.Raycaster(), cursor = new THREE.Vector2(), temp = new THREE.Object3D();
  const matrix = new THREE.Matrix4(), normal = new THREE.Vector3(), localHeading = new THREE.Vector3(), quaternion = new THREE.Quaternion();
  const worldPosition = new THREE.Vector3(), worldNormal = new THREE.Vector3(), cameraDirection = new THREE.Vector3();
  const inverseQuaternion = new THREE.Quaternion(), heading = new THREE.Vector3();

  const staticMeshes = [], towns = new Map(), bars = new Map(), texts = [], monsters = new Map(), hits = new Map(), deaths = new Map();
  let contacts,terrain = null, water = null, heroBatch = null, heroCapacity = 0, radius = BASE_RADIUS;
  let state = null, yaw = 0, pitch = .18, zoom = 1, width = 0, height = 0, baseDistance = 1, fitRadius = 1, now = 0;

  const starPositions = [];
  for (let i = 0; i < 160; i++) {
    const y = 1 - 2 * (i + .5) / 160, r = Math.sqrt(1 - y * y), a = i * 2.399963;
    starPositions.push(Math.cos(a) * r * 90, y * 90, Math.sin(a) * r * 90);
  }
  const starsGeometry = new THREE.BufferGeometry(); starsGeometry.setAttribute('position', new THREE.Float32BufferAttribute(starPositions, 3));
  const stars = new THREE.Points(starsGeometry, new THREE.PointsMaterial({ color: 0x7dafa9, size: .07, transparent: true, opacity: .5, sizeAttenuation: true })); scene.add(stars);

  const attachmentMatrix = (p, altitude = 0, direction = null, scale = 1) => {
    normal.set(...p).normalize();
    const h = terrainHeight(p, worldKey(state));
    temp.position.copy(normal).multiplyScalar(radius + h + altitude);
    temp.quaternion.setFromUnitVectors(UP, normal);
    if (direction) {
      inverseQuaternion.copy(temp.quaternion).invert(); localHeading.set(...direction).applyQuaternion(inverseQuaternion);
      quaternion.setFromAxisAngle(UP, Math.atan2(localHeading.x, localHeading.z)); temp.quaternion.multiply(quaternion);
    }
    temp.scale.setScalar(scale); temp.updateMatrix(); return temp.matrix;
  };
  const front = p => {
    normal.set(...p); worldNormal.copy(normal).applyQuaternion(globe.quaternion);
    worldPosition.copy(worldNormal).multiplyScalar(radius); cameraDirection.copy(camera.position).sub(worldPosition);
    return worldNormal.dot(cameraDirection) > -radius * .02;
  };
  const project = (p, altitude = 0) => {
    normal.set(...p).normalize();
    worldPosition.copy(normal).multiplyScalar(radius + terrainHeight(p, worldKey(state)) + altitude);
    worldPosition.applyQuaternion(globe.quaternion).project(camera);
    const x=(worldPosition.x+1)*width/2,y=(1-worldPosition.y)*height/2,inFrame=Math.abs(worldPosition.x)<1.1&&Math.abs(worldPosition.y)<1.1;return{x,y,visible:inFrame&&front(p)};
  };
  const view=createView(), populations=[], surfaces=[], helpers=[], sample=monitor();
  const debug=new URLSearchParams(location.search).get('debug');
  const panel=debug?document.createElement('pre'):null;
  if(panel){
    panel.style.cssText='position:fixed;left:8px;top:15%;background:#10232dec;color:white;padding:8px;pointer-events:none;z-index:10;font:11px monospace';
    document.body.append(panel);
  }
  let quality=1,dirty=true,visibleStatic=0,totalStatic=0,lastView='',lastReport=-1,lastAmbient=-1;
  renderer.shadowMap.autoUpdate=false;
  const register=pop=>{
    populations.push(pop);
    totalStatic+=pop.total;
    for(const mesh of pop.meshes){
      if(pop.meshes.length>1&&debug!=='lod'){
        mesh.material=breeze(mesh.material,clock);
        mesh.userData.ownedMaterial=true;
      }
      globe.add(mesh);
      staticMeshes.push(mesh);
    }
    if(debug==='chunks')for(const cell of pop.cells){
      const box=new THREE.Box3().setFromCenterAndSize(cell.center,new THREE.Vector3(1,1,1));
      const helper=new THREE.Box3Helper(box,0xffcb70);
      globe.add(helper);helpers.push(helper);
    }
  };
  const addStaticBatch=(shape,color,entries,shadow)=>{
    register(population(entries.map(transform=>({transform})),sharedGeometry[shape],modelMaterial(color),0,shadow,false));
  };
  const staticPart = (p, shape, color, position, scale, rotation, store) => {
    matrix.copy(attachmentMatrix(p)); const child = new THREE.Object3D();
    child.position.set(...position); child.scale.set(...scale); if (rotation) child.rotation.set(...rotation); child.updateMatrix();
    const key = shape + ':' + color;
    if (!store.has(key)) store.set(key, { shape, color, matrices: [] });
    store.get(key).matrices.push(new THREE.Matrix4().multiplyMatrices(matrix, child.matrix));
  };

  const disposeWorld = (retainSurface=false) => {
    populations.length=surfaces.length=totalStatic=0;
    for(const h of helpers){globe.remove(h);h.dispose();}
    helpers.length=0;
    dirty=true;
    for(const batch of monsters.values()){
      globe.remove(batch.far);
      batch.far.dispose();
      batch.far.geometry.dispose();
    }
    for (const batch of monsters.values()) batch.dispose(); monsters.clear();
    staticMeshes.forEach(mesh => { globe.remove(mesh); mesh.dispose?.(); mesh.userData.low?.dispose(); if(mesh.userData.ownedGeometry)mesh.geometry.dispose(); if(mesh.userData.ownedMaterial)mesh.material.dispose(); }); staticMeshes.length = 0;
    towns.forEach(town => globe.remove(town.root)); towns.clear();
    if (terrain&&!retainSurface) { globe.remove(terrain); terrain.geometry.dispose(); terrain.material.dispose(); }
    if (water&&!retainSurface) { globe.remove(water); water.geometry.dispose(); water.material.dispose(); }
    bars.forEach(el => el.remove()); bars.clear(); hits.clear(); deaths.clear();
    texts.forEach(t => t.el.remove()); texts.length = 0;
  };
  const prepareWorld = async (s,stage,keepView=false) => {
    const previous=[yaw,pitch,zoom];
    disposeWorld(keepView); state=s; radius=BASE_RADIUS*Math.sqrt(mapScale(s.map));const home=s.towns[0].p;yaw=-Math.atan2(home[0],home[2]);pitch=Math.asin(home[1]);zoom=1;
    const roads=generateRoads(worldKey(s),s.towns[0].p,s.towns.slice(1));
    const fields=generateFields(worldKey(s),s.towns,roads);
    let geo=terrain?.geometry;
    if(!keepView){
    await stage("Поднимаем горы…");
    geo = new THREE.SphereGeometry(radius, 256, 192);
    const positions = geo.attributes.position, normals = geo.attributes.normal, colors = [];
    const color = new THREE.Color(), sand = new THREE.Color(0xaaa783), grass = new THREE.Color(0x829e64), meadow = new THREE.Color(0x93aa72), stone = new THREE.Color(0x90998b), snow = new THREE.Color(0xe2e8de);
    const tangent = new THREE.Vector3(), bitangent = new THREE.Vector3(), radial = new THREE.Vector3(), pa = new THREE.Vector3(), pb = new THREE.Vector3();
    const smooth = (lo, hi, value) => { const t = clamp((value - lo) / (hi - lo), 0, 1); return t * t * (3 - 2 * t); };
    for (let i = 0; i < positions.count; i++) {
      if(i&&i%4096===0)await new Promise(resolve=>requestAnimationFrame(resolve));
      radial.fromBufferAttribute(positions, i).normalize(); const p = radial.toArray(), h = terrainHeight(p, worldKey(s));
      normal.copy(radial).multiplyScalar(radius + h); positions.setXYZ(i, normal.x, normal.y, normal.z);
      // Derive normals from the continuous height field, including sphere seams and poles.
      tangent.crossVectors(Math.abs(radial.y) > .9 ? new THREE.Vector3(1, 0, 0) : UP, radial).normalize();
      bitangent.crossVectors(radial, tangent).normalize();
      const sample = (axis, sign) => { const v = radial.clone().addScaledVector(axis, sign * .0002).normalize(); return v.multiplyScalar(radius + terrainHeight(v.toArray(), worldKey(s))); };
      pa.copy(sample(tangent, 1)).sub(sample(tangent, -1)); pb.copy(sample(bitangent, 1)).sub(sample(bitangent, -1));
      normal.crossVectors(pa, pb).normalize(); normals.setXYZ(i, normal.x, normal.y, normal.z);
      color.copy(sand).lerp(grass, smooth(SEA_LEVEL - .008, SEA_LEVEL + .035, h));
      color.lerp(meadow, smooth(.035, .14, h));
      const mountain = mountainInfluence(p, worldKey(s)), slope = 1 - normal.dot(radial);
      color.lerp(stone, smooth(.02, .24, mountain));
      const snowLine = .65 + Math.sin(p[0]*73+p[2]*41)*.035;
      color.lerp(snow, smooth(snowLine, snowLine+.22, h) * (1-smooth(.25,.65,slope)));
      const variation = Math.sin(p[0] * 19 + p[1] * 11) * Math.cos(p[2] * 15 - p[1] * 7) * .012;
      const biome=biomeAt(p,worldKey(s));if(h>SEA_LEVEL&&biome.mountains<.02){color.lerp(new THREE.Color(0x456f43),biome.forest*.34);color.lerp(new THREE.Color(0xa6b778),biome.clearing*.15);}
      color.offsetHSL(0, 0, variation); colors.push(color.r, color.g, color.b);
    }
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    terrain = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .97 })); terrain.receiveShadow = true; globe.add(terrain);
    water = new THREE.Mesh(new THREE.SphereGeometry(radius + SEA_LEVEL, 192, 128), breeze(new THREE.MeshStandardMaterial({ color: 0x477f86, roughness: .38, metalness: .12 }),clock,true)); globe.add(water);
    }
    await stage("Прокладываем дороги…");
    for(const mesh of [...combineRibbons(createRiverMeshes(worldKey(s),radius)),...createFieldMeshes(fields,geo)]){globe.add(mesh);staticMeshes.push(mesh);}
    const parts = new Map(), seed=worldKey(s), roadPoints=[];
    for(const mesh of combineRibbons(createRoadMeshes(roads,seed,radius,geo))){globe.add(mesh);staticMeshes.push(mesh);}
    for(const road of roads){
      roadPoints.push(...road.points);
      const landmark=road.landmark;if(!landmark||landmark.type==='settlement')continue;
      const p=landmark.p;
      if(landmark.type==='ruins'){
        for(const [x,z,h] of [[-.1,0,.2],[.07,.06,.12],[.1,-.08,.24]])staticPart(p,'box',0xaaa994,[x,h/2,z],[.06,h,.07],[0,.2,0],parts);
        staticPart(p,'box',0x999c86,[0,.025,0],[.28,.05,.22],null,parts);
      }else if(landmark.type==='camp'){
        staticPart(p,'cone',0xb99f6b,[0,.09,0],[.13,.18,.11],[0,.4,0],parts);
        for(let i=0;i<5;i++)staticPart(p,'rock',0x8e9584,[.18+Math.cos(i*1.25)*.035,.015,Math.sin(i*1.25)*.035],[.025,.02,.025],null,parts);
      }else for(let i=0;i<5;i++){
        const x=Math.cos(i*1.256)*.16,z=Math.sin(i*1.256)*.16;
        staticPart(p,'cylinder',0x796042,[x,.07,z],[.025,.14,.025],null,parts);
        staticPart(p,'foliage',0x67864d,[x,.22,z],[.1,.14,.1],null,parts);
      }
    }
    await stage("Высаживаем леса…");
    const plants={oak:[],fir:[],rocks:[],bush:[]};
    const vegetation=generateVegetation(seed,Math.min(12000,Math.round(8000*Math.sqrt(mapScale(s.map)))),fields);
    for(const [i,item] of vegetation.entries()){
      const {p,type,broadleaf,rotation}=item,size=item.size*TREE_SCALE;
      if([...s.targets,...s.towns].some(t=>t.p.reduce((v,x,j)=>v+x*p[j],0)>Math.cos(.2/radius)))continue;
      if(roadPoints.some(q=>q.reduce((v,x,j)=>v+x*p[j],0)>Math.cos((type==='tree'?.16:.08)/radius)))continue;
      if(type==='deadwood'){
        staticPart(p,'cylinder',0x776045,[0,.025,0],[.025,.11,.025],[0,rotation,Math.PI/2],parts);
        staticPart(p,'cylinder',0x9b8054,[.065,.025,.02],[.025,.05,.025],null,parts);
      }else if(['rock','tree','bush'].includes(type)){
        const id=type==='tree'?(broadleaf?'oak':'fir'):type==='rock'?'rocks':'bush';
        const scale=item.size*(type==='rock'?.38:type==='bush'?.58:.93);
        const transform=attachmentMatrix(p,-.003,null,scale).clone().multiply(new THREE.Matrix4().makeRotationY(rotation));
        plants[id].push({transform,center:new THREE.Vector3().setFromMatrixPosition(transform)});
      }else{
        for(let j=0;j<3;j++)staticPart(p,'blade',i%2?0x91a56a:0x71915b,[(j-1)*.025,.025*size,Math.sin(j)*.018],[.012*size,.07*size,.012*size],[.15,rotation,j*.15],parts);
        if(type==='flowers')for(let j=0;j<3;j++)staticPart(p,'foliage',i%2?0xe4c782:0xb4a3c4,[(j-1)*.025,.065*size,0],[.014,.012,.014],null,parts);
      }
    }
    for(const [id,items] of Object.entries(plants)){
      if(!items.length)continue;
      const {geometry,material}=sceneryModel(id);
      register(population(items,geometry,material,id==='bush'?.04:id==='rocks'?.055:.078,true,debug==='lod'));
    }
    for(const mesh of [terrain,water,...staticMeshes]){
      if(mesh.isInstancedMesh)continue;
      const compact=mesh.userData.compact??=surfaceChunks(mesh.geometry);
      if(compact)surfaces.push(compact);
    }
    await stage('Собираем отряды…');
    for (const entry of parts.values()) addStaticBatch(entry.shape, entry.color, entry.matrices, !['paver','blade'].includes(entry.shape));
    for (let skin = 0; skin < 6; skin++) {
      const entities = s.targets.filter(t => (t.skin || 0) === skin), batch = createRigBatch(compactRig(enemyRig(skin),"skin"+skin), entities.length, globe);
      const baked=sceneryModel('enemy'+skin,enemyRig(skin));
      batch.far=new THREE.InstancedMesh(overviewGeometry(baked.geometry,.042),baked.material,Math.max(1,entities.length));
      batch.far.frustumCulled=false;
      batch.far.receiveShadow=true;
      globe.add(batch.far);
      batch.cells=partition(entities.map((enemy,index)=>{
        const transform=attachmentMatrix(enemy.p).clone();
        const center=new THREE.Vector3(0,.15,0).applyMatrix4(transform);
        return {enemy,index,transform,center,radius:.35};
      }));
      batch.visible=[];
      monsters.set(skin,batch);
    }
    contacts=contactBatch(s.targets.length+s.towns.length+Math.max(32,s.groups.length*2));
    globe.add(contacts);
    staticMeshes.push(contacts);
    sun.shadow.camera.left = -radius * 1.15; sun.shadow.camera.right = radius * 1.15;
    sun.shadow.camera.top = radius * 1.15; sun.shadow.camera.bottom = -radius * 1.15;
    sun.position.set(-radius * 1.4, radius * 2, radius * 2.2); sun.shadow.camera.far = radius * 8; sun.shadow.camera.updateProjectionMatrix();
    if(keepView)[yaw,pitch,zoom]=previous;
    width = 0;
  };
  const resize = () => {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (w === width && h === height) return;
    width = w; height = h; renderer.setSize(w, h, false); camera.aspect = w / h;
    const top = h < 650 ? 165 : 215, bottom = h < 650 ? 125 : 175, available = Math.max(100, h - top - bottom);
    const centerY = top + available / 2; fitRadius = Math.min(w * .465, available * .43);
    baseDistance = radius * Math.sqrt(1 + Math.pow(h / (2 * fitRadius * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2)), 2));
    camera.setViewOffset(w, h, 0, h / 2 - centerY, w, h); camera.far = Math.max(1000, baseDistance * 5); camera.updateProjectionMatrix();
  };
  const syncTowns = s => {
    for (const town of s.towns) if (!towns.has(town.id)) {
      const model = {root:sceneryModel('cottage')}; model.root.matrixAutoUpdate = false; model.root.matrix.copy(attachmentMatrix(town.p));
      model.root.traverse(child => { if (child.isMesh) { child.castShadow = true; child.receiveShadow = true; } });
      model.node = town; globe.add(model.root); towns.set(town.id, model);
    }
  };
  const syncHeroes = s => {
    if (s.groups.length <= heroCapacity && heroBatch) return;
    dirty=true;heroBatch?.dispose(); heroCapacity = Math.max(4, s.groups.length * 2);
    heroBatch = createRigBatch(compactRig(heroRig(),"hero"), heroCapacity, globe, true);

  };
  const clock={value:0};
  const contactMatrix=new THREE.Matrix4(),contactScale=new THREE.Vector3();
  const contact=(matrix,r)=>{
    if(contacts.count>=contacts.instanceMatrix.count)return;
    contactMatrix.copy(matrix).scale(contactScale.set(r,1,r));
    const a=contactMatrix.elements;
    a[12]+=a[4]*.006;a[13]+=a[5]*.006;a[14]+=a[6]*.006;
    contacts.setMatrixAt(contacts.count++,contactMatrix);
  };
  const active=new Map(), activeIds=new Set(), heroCenter=new THREE.Vector3();
  const heroFrames=new WeakMap();
  const finish=(batch,count)=>{
    for(const mesh of batch.meshes)upload(mesh,count);
  };
  const changeQuality=q=>{
    quality=q;
    const profile=profiles[q];
    renderer.setPixelRatio(Math.min(devicePixelRatio||1,profile.ratio));
    sun.shadow.mapSize.setScalar(profile.shadow);
    sun.shadow.map?.dispose();
    sun.shadow.map=null;
    dirty=true;
  };
  const draw = (s, time) => {
    const start=performance.now();
    now=time;
    clock.value=time;
    state=s;
    resize();
    syncTowns(s);
    syncHeroes(s);
    const key=[yaw,pitch,zoom,width,height].join('/');
    const moving=lastView!==key;
    lastView=key;
    const {fps,q}=sample(start,quality);
    if(q!==quality)changeQuality(q);
    const refresh=dirty||moving;
    if(refresh){
      globe.rotation.set(pitch,yaw,0,'XYZ');
      globe.updateMatrixWorld(true);
      camera.position.set(0,0,radius+(baseDistance-radius)/zoom);
      camera.lookAt(0,0,0);
      camera.updateMatrixWorld();
      view.update(camera,globe,radius,height);
      visibleStatic=0;
      for(const compact of surfaces)compact(view);
      for(const pop of populations)visibleStatic+=pop.update(view,quality);
      for(const town of towns.values()){
        heroCenter.set(0,.22,0).applyMatrix4(town.root.matrix);
        town.root.visible=view.visible(heroCenter,.49);
      }
      for(const batch of monsters.values()){
        batch.visible.length=0;
        for(const cell of batch.cells){
          if(!view.visible(cell.center,cell.radius))continue;
          for(const item of cell.items){
            if(!view.visible(item.center,item.radius))continue;
            const px=view.pixels(item.center,.32);
            if(px<1)continue;
            item.lod=level(px,item.lod);
            batch.visible.push(item);
          }
        }
      }
      dirty=false;
    }
    contacts.count=0;
    for(const town of towns.values())if(town.root.visible)contact(town.root.matrix,.32);
    active.clear();
    for(const g of s.groups)if(g.state==='clear')active.set(g.target,g);
    let enemyCount=0,heroCount=0,animated=false,heroMotion=false;
    for(const batch of monsters.values()){
      let near=0,far=0,changed=refresh;
      for(const item of batch.visible){
        const {enemy,index,transform,lod}=item;
        const death=deaths.get(enemy.id),deathAge=death===undefined?-1:time-death;
        if(enemy.done&&(deathAge<0||deathAge>.45))continue;
        const hit=hits.get(enemy.id),age=hit===undefined?-1:time-hit;
        const fighting=active.has(enemy.id);
        enemyCount++;
        if(lod<3&&!enemy.done)contact(transform,.14);
        if(lod>=2&&!fighting&&!enemy.done&&age<0){
          batch.far.setMatrixAt(far++,transform);
          continue;
        }
        const rate=lod>=3?12:lod===2?30:60;
        const frame=Math.floor(time*rate);
        if(refresh||item.slot!==near||item.frame!==frame||age>=0||enemy.done||item.fighting!==fighting){
          poseEnemy(batch.rig,time+index*.74,fighting,age,deathAge);
          batch.set(near,transform,age>=0&&age<.09);
          item.frame=frame;
          item.slot=near;
          item.fighting=fighting;
          changed=true;
        }
        near++;
      }
      if(refresh||batch.far.count!==far||batch.near!==near||hits.size||deaths.size){
        upload(batch.far,far);
        animated=true;
      }
      batch.near=near;
      if(changed||refresh||batch.meshes[0].count!==near)finish(batch,near);
      animated||=changed;
    }
    for(const group of s.groups){
      heroCenter.set(...group.p).multiplyScalar(radius+.2);
      if(!view.visible(heroCenter,.8)||view.pixels(heroCenter,.37)<1)continue;
      const size=view.pixels(heroCenter,.37);
      const frame=Math.floor(time*(size<15?12:size<40?30:60));
      let cached=heroFrames.get(group);
      if(!cached){cached={};heroFrames.set(group,cached);}
      if(!refresh&&cached.slot===heroCount&&cached.frame===frame&&cached.state===group.state&&cached.carried===group.carried){
        contact(cached.transform,.12);
        heroCount++;
        continue;
      }
      cached.slot=heroCount;cached.frame=frame;cached.state=group.state;cached.carried=group.carried;
      heroMotion=true;
      const pose=attackPose(s,group);
      poseHero(heroBatch.rig,group,pose,time);
      let p=group.p;
      const combat=group.state==='clear'?1:group.recovery>0?group.recovery/group.recoveryDuration:0;
      if(combat&&group.heading){const offset=unit(group.p.map((v,j)=>v-group.heading[j]*.24/radius*combat));if(isWalkable(offset,worldKey(s))&&canTraverse(group.p,offset,worldKey(s)))p=offset;}
      cached.transform??=new THREE.Matrix4();
      cached.transform.copy(attachmentMatrix(p,0,group.heading));
      contact(cached.transform,.12);
      heroBatch.set(heroCount++,cached.transform);
    }
    const heroChanged=heroBatch.meshes[0].count!==heroCount;
    if(heroMotion||heroChanged||refresh)finish(heroBatch,heroCount);
    for(const mesh of heroBatch.meshes)mesh.castShadow=quality>0;
    renderer.shadowMap.needsUpdate=refresh||heroChanged||(quality>0&&heroMotion);
    activeIds.clear();
    for (const group of active.values()) {
      const enemy = s.targets.find(t => t.id === group.target); if (!enemy) continue;
      activeIds.add(group.id); let el = bars.get(group.id);
      if (!el) { el = document.createElement('div'); el.className = 'battlebar-3d'; el.innerHTML = '<i></i>'; overlay.appendChild(el); bars.set(group.id, el); }
      const screen = project(enemy.p, .43); el.hidden = !screen.visible;
      el.style.transform = `translate3d(${screen.x}px,${screen.y}px,0)`;
      el.firstElementChild.style.width = Math.max(0, 100 * (1 - group.hp / group.maxHp)) + '%';
    }
    for (const [id, el] of bars) if (!activeIds.has(id)) { el.remove(); bars.delete(id); }
    for (let i = texts.length - 1; i >= 0; i--) {
      const text = texts[i], age = time - text.at;
      if (age > 1.2) { text.el.remove(); texts.splice(i, 1); continue; }
      const screen = project(text.p, .36 + age * .15); text.el.hidden = !screen.visible;
      text.el.style.transform = `translate3d(${screen.x}px,${screen.y}px,0)`; text.el.style.opacity = String(Math.min(1, (1.2 - age) * 2));
    }
    for (const [id, at] of hits) if (time - at > .5) hits.delete(id);
    for (const [id, at] of deaths) if (time - at > .6) deaths.delete(id);
    const ambient=quality>0&&time-lastAmbient>1/24;
    if(!refresh&&!animated&&!heroChanged&&!heroMotion&&!texts.length&&!ambient)return;
    lastAmbient=time;
    upload(contacts,contacts.count);
    renderer.render(scene,camera);
    if(refresh||time-lastReport>.4){
      lastReport=time;
      const {calls,triangles}=renderer.info.render;

      const visible=visibleStatic+enemyCount+heroCount;
      const total=totalStatic+s.targets.length+s.groups.length;
      Object.assign(canvas.dataset,{renderer:'three-webgl2',zoom:zoom.toFixed(2),drawCalls:calls,triangles,worldRadius:radius.toFixed(2),visible,quality});
      if(panel)panel.textContent=String(fps)+' FPS · '+(performance.now()-start).toFixed(1)+' мс CPU'+'\n'+calls+' вызовов · '+triangles+' △\nВидно '+visible+' · скрыто '+(total-visible)+'\nКачество '+['низкое','среднее','высокое'][quality];
    }
  };
  const event = (type, data) => {
    if (type === 'clear') deaths.set(data.id, now);
    if (type === 'hit') hits.set(data.targetId, now);
    if ((type !== 'hit' && type !== 'deposit') || texts.length >= 60) return;
    const el = document.createElement('span'); el.className = 'floating-3d' + (data.critical ? ' critical' : '');
    el.textContent = type === 'deposit' ? '+' + Math.floor(data.value) + ' ◆' : (data.critical ? 'КРИТ ' : '') + Math.round(data.damage);
    overlay.appendChild(el); texts.push({ el, p: [...data.p], at: now });
  };
  const surfacePoint = (clientX, clientY) => {
    if (!terrain) return null;
    const rect = canvas.getBoundingClientRect(); cursor.set((clientX - rect.left) / rect.width * 2 - 1, -(clientY - rect.top) / rect.height * 2 + 1);
    raycaster.setFromCamera(cursor, camera); const intersection = raycaster.intersectObjects([terrain, water], false)[0];
    return intersection ? globe.worldToLocal(intersection.point.clone()).normalize().toArray() : null;
  };
  const pick = (clientX, clientY) => {
    if (!state) return null;
    const rect = canvas.getBoundingClientRect(), x = clientX - rect.left, y = clientY - rect.top;
    let nearest = null, distance = 21;
    for (const node of [...state.targets, ...state.towns]) {
      if (node.done) continue;
      const screen = project(node.p, node.kind === 'monster' ? .13 : .2); if (!screen.visible) continue;
      const d = Math.hypot(screen.x - x, screen.y - y); if (d < distance) { nearest = node; distance = d; }
    }
    return nearest;
  };
  return {
    prepareWorld, draw, event, pick, surfacePoint,
    isLand: p => state && isNavigable(p,worldKey(state)),
    rotate: (dx, dy) => { const sensitivity = Math.max(50, fitRadius * Math.sqrt(zoom)); yaw += dx / sensitivity; pitch = clamp(pitch + dy / sensitivity, -1.35, 1.35); },
    zoomBy: factor => { zoom = clamp(zoom * factor, .7, 14 * Math.sqrt(state ? mapScale(state.map) : 1)); },
    resetView: () => { yaw = 0; pitch = .18; zoom = 1; },
    stats: () => ({ calls: renderer.info.render.calls, triangles: renderer.info.render.triangles, geometries: renderer.info.memory.geometries, heroWorldHeight: .37, radius }),
    dispose: () => { panel?.remove(); disposeWorld(); heroBatch?.dispose(); renderer.dispose(); starsGeometry.dispose(); stars.material.dispose(); },
  };
};
