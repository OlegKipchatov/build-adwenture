import { biomeAt,generateFields } from './ecology.js';
import { createRiverMeshes,createFieldMeshes } from './nature-3d.js';
import { createRoadMeshes } from './roads-3d.js';
import { generateRoads, generateVegetation } from './scenery.js';
import { terrainHeight, terrainType, mountainInfluence, isWalkable, SEA_LEVEL, TREE_SCALE } from './terrain.js';
import { canTraverse, isNavigable } from './navigation.js';
export { terrainHeight } from './terrain.js';
import * as THREE from './vendor/three.module.js';
import { attackPose, mapScale, unit, worldKey } from './engine.js';
import { createHeroRig, animateHero, createMonsterRig, animateMonster, createRigBatch, createTownModel, sharedGeometry, modelMaterial } from './models-3d.js';

const UP = new THREE.Vector3(0, 1, 0), WHITE = new THREE.Color(1, 1, 1);
const BASE_RADIUS = 5;

const point = p => new THREE.Vector3(...p);
const clamp = (v, min, max) => Math.min(max, Math.max(min, v));

export const createPlanetRenderer = (canvas, overlay) => {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(35, 1, .05, 1000);
  const globe = new THREE.Group(); scene.add(globe);
  const hemisphere = new THREE.HemisphereLight(0xc8e1e9, 0x374b31, 2.2); scene.add(hemisphere);
  const sun = new THREE.DirectionalLight(0xffebc6, 3.1); sun.position.set(-7, 11, 12); sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -.0005; sun.shadow.normalBias = .018; scene.add(sun);
  const rim = new THREE.DirectionalLight(0x9abcca, .9); rim.position.set(6, -2, -8); scene.add(rim);
  const raycaster = new THREE.Raycaster(), cursor = new THREE.Vector2(), temp = new THREE.Object3D();
  const matrix = new THREE.Matrix4(), normal = new THREE.Vector3(), localHeading = new THREE.Vector3(), quaternion = new THREE.Quaternion();
  const worldPosition = new THREE.Vector3(), worldNormal = new THREE.Vector3(), cameraDirection = new THREE.Vector3();
  const inverseQuaternion = new THREE.Quaternion(), heading = new THREE.Vector3();
  const zeroMatrix = new THREE.Matrix4().makeScale(0, 0, 0);
  const staticMeshes = [], towns = new Map(), bars = new Map(), texts = [], monsters = new Map(), hits = new Map(), deaths = new Map();
  let terrain = null, water = null, heroBatch = null, heroCapacity = 0, targetsRef = null, radius = BASE_RADIUS;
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
  const addStaticBatch = (shape, color, entries, castShadow = false) => {
    if (!entries.length) return;
    const mesh = new THREE.InstancedMesh(sharedGeometry[shape], modelMaterial(color), entries.length);
    entries.forEach((entry, i) => { mesh.setMatrixAt(i, entry); }); mesh.castShadow = castShadow; mesh.receiveShadow = true;
    globe.add(mesh); staticMeshes.push(mesh);
  };
  const staticPart = (p, shape, color, position, scale, rotation, store) => {
    matrix.copy(attachmentMatrix(p)); const child = new THREE.Object3D();
    child.position.set(...position); child.scale.set(...scale); if (rotation) child.rotation.set(...rotation); child.updateMatrix();
    const key = shape + ':' + color;
    if (!store.has(key)) store.set(key, { shape, color, matrices: [] });
    store.get(key).matrices.push(new THREE.Matrix4().multiplyMatrices(matrix, child.matrix));
  };

  const disposeWorld = () => {
    for (const batch of monsters.values()) batch.dispose(); monsters.clear();
    staticMeshes.forEach(mesh => { globe.remove(mesh); mesh.dispose?.(); if(mesh.userData.ownedGeometry)mesh.geometry.dispose(); if(mesh.userData.ownedMaterial)mesh.material.dispose(); }); staticMeshes.length = 0;
    towns.forEach(town => globe.remove(town.root)); towns.clear();
    if (terrain) { globe.remove(terrain); terrain.geometry.dispose(); terrain.material.dispose(); }
    if (water) { globe.remove(water); water.geometry.dispose(); water.material.dispose(); }
    bars.forEach(el => el.remove()); bars.clear(); hits.clear(); deaths.clear();
    texts.forEach(t => t.el.remove()); texts.length = 0;
  };
  const buildWorld = s => {
    disposeWorld(); state=s; targetsRef=s.targets; radius=BASE_RADIUS*Math.sqrt(mapScale(s.map));const home=s.towns[0].p;yaw=-Math.atan2(home[0],home[2]);pitch=Math.asin(home[1]);zoom=1;
    const roads=generateRoads(worldKey(s),s.towns[0].p,s.towns.slice(1));
    const fields=generateFields(worldKey(s),s.towns,roads);
    const geo = new THREE.SphereGeometry(radius, 256, 192), positions = geo.attributes.position, normals = geo.attributes.normal, colors = [];
    const color = new THREE.Color(), sand = new THREE.Color(0xaaa783), grass = new THREE.Color(0x829e64), meadow = new THREE.Color(0x93aa72), stone = new THREE.Color(0x90998b), snow = new THREE.Color(0xe2e8de);
    const tangent = new THREE.Vector3(), bitangent = new THREE.Vector3(), radial = new THREE.Vector3(), pa = new THREE.Vector3(), pb = new THREE.Vector3();
    const smooth = (lo, hi, value) => { const t = clamp((value - lo) / (hi - lo), 0, 1); return t * t * (3 - 2 * t); };
    for (let i = 0; i < positions.count; i++) {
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
    water = new THREE.Mesh(new THREE.SphereGeometry(radius + SEA_LEVEL, 192, 128), new THREE.MeshStandardMaterial({ color: 0x477f86, roughness: .38, metalness: .12 })); globe.add(water);
    for(const mesh of [...createRiverMeshes(worldKey(s),radius),...createFieldMeshes(fields,geo)]){globe.add(mesh);staticMeshes.push(mesh);}
    const parts = new Map(), seed=worldKey(s), roadPoints=[];
    for(const mesh of createRoadMeshes(roads,seed,radius,geo)){globe.add(mesh);staticMeshes.push(mesh);}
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
    const vegetation=generateVegetation(seed,Math.min(12000,Math.round(8000*Math.sqrt(mapScale(s.map)))),fields);
    for(const [i,item] of vegetation.entries()){
      const {p,type,broadleaf,rotation}=item,size=item.size*TREE_SCALE;
      if([...s.targets,...s.towns].some(t=>t.p.reduce((v,x,j)=>v+x*p[j],0)>Math.cos(.2/radius)))continue;
      if(roadPoints.some(q=>q.reduce((v,x,j)=>v+x*p[j],0)>Math.cos((type==='tree'?.16:.08)/radius)))continue;
      if(type==='deadwood'){
        staticPart(p,'cylinder',0x776045,[0,.025,0],[.025,.11,.025],[0,rotation,Math.PI/2],parts);
        staticPart(p,'cylinder',0x9b8054,[.065,.025,.02],[.025,.05,.025],null,parts);
      }else if(type==='rock'){
        staticPart(p,'rock',0x949c86,[0,.025,0],[.05,.04,.035],[0,rotation,.2],parts);
      }else if(type==='tree'){
        staticPart(p,'cylinder',0x796042,[0,.12*size,0],[.027*size,.24*size,.027*size],null,parts);
        if(broadleaf){
          staticPart(p,'foliage',i%2?0x4f7849:0x658851,[0,.34*size,0],[.17*size,.18*size,.15*size],null,parts);
          staticPart(p,'foliage',0x6a8d52,[.07*size,.42*size,.015*size],[.12*size,.13*size,.12*size],null,parts);
        }else{
          staticPart(p,'cone',i%3?0x37674b:0x507e51,[0,.33*size,0],[.16*size,.4*size,.16*size],[0,rotation,0],parts);
          staticPart(p,'cone',0x50794c,[0,.46*size,0],[.11*size,.25*size,.11*size],[0,rotation,0],parts);
        }
      }else if(type==='bush'){
        for(let j=0;j<3;j++)staticPart(p,'foliage',j%2?0x789354:0x547b49,[(j-1)*.04*size,.045*size,Math.sin(j)*.025*size],[.055*size,.055*size,.05*size],null,parts);
      }else{
        for(let j=0;j<3;j++)staticPart(p,'blade',i%2?0x91a56a:0x71915b,[(j-1)*.025,.025*size,Math.sin(j)*.018],[.012*size,.07*size,.012*size],[.15,rotation,j*.15],parts);
        if(type==='flowers')for(let j=0;j<3;j++)staticPart(p,'foliage',i%2?0xe4c782:0xb4a3c4,[(j-1)*.025,.065*size,0],[.014,.012,.014],null,parts);
      }
    }
    for (const entry of parts.values()) addStaticBatch(entry.shape, entry.color, entry.matrices, !['paver','blade'].includes(entry.shape));
    for (let skin = 0; skin < 6; skin++) {
      const entities = s.targets.filter(t => (t.skin || 0) === skin), batch = createRigBatch(createMonsterRig(skin), entities.length, globe);
      batch.entities = entities; batch.zeroed = new Set(); monsters.set(skin, batch);
    }
    sun.shadow.camera.left = -radius * 1.15; sun.shadow.camera.right = radius * 1.15;
    sun.shadow.camera.top = radius * 1.15; sun.shadow.camera.bottom = -radius * 1.15;
    sun.position.set(-radius * 1.4, radius * 2, radius * 2.2); sun.shadow.camera.far = radius * 8; sun.shadow.camera.updateProjectionMatrix();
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
      const model = createTownModel(); model.root.matrixAutoUpdate = false; model.root.matrix.copy(attachmentMatrix(town.p));
      model.root.traverse(child => { if (child.isMesh) { child.castShadow = true; child.receiveShadow = true; } });
      model.node = town; globe.add(model.root); towns.set(town.id, model);
    }
  };
  const syncHeroes = s => {
    if (s.groups.length <= heroCapacity && heroBatch) return;
    heroBatch?.dispose(); heroCapacity = Math.max(4, s.groups.length * 2);
    heroBatch = createRigBatch(createHeroRig(), heroCapacity, globe, true);
    for (let i = 0; i < heroCapacity; i++) heroBatch.set(i, zeroMatrix);
  };
  const draw = (s, time) => {
    now = time; const changed=targetsRef!==s.targets,added=!changed&&towns.size!==s.towns.length;
    if(changed||added){const view=[yaw,pitch,zoom];buildWorld(s);if(added)[yaw,pitch,zoom]=view;} state = s; resize(); syncTowns(s); syncHeroes(s);
    globe.rotation.set(pitch, yaw, 0, 'XYZ'); globe.updateMatrixWorld(true);
    camera.position.set(0, 0, radius + (baseDistance - radius) / zoom); camera.lookAt(0, 0, 0); camera.updateMatrixWorld();
    const active = new Map(s.groups.filter(g => g.state === 'clear').map(g => [g.target, g]));
    for (const batch of monsters.values()) {
      batch.entities.forEach((enemy, index) => {
        const death = deaths.get(enemy.id), deathAge = death === undefined ? -1 : time - death;
        if (enemy.done && (deathAge < 0 || deathAge > .45)) {
          if (!batch.zeroed.has(index)) { batch.set(index, zeroMatrix); batch.zeroed.add(index); } return;
        }
        if (!front(enemy.p) && targetsRef === s.targets && batch.initialized) return;
        const hit = hits.get(enemy.id), age = hit === undefined ? -1 : time - hit;
        animateMonster(batch.rig, time + index * .74, active.has(enemy.id), age, deathAge);
        batch.set(index, attachmentMatrix(enemy.p), age >= 0 && age < .09);
      });
      batch.initialized = true; batch.flush();
    }
    s.groups.forEach((group, i) => {
      const pose = attackPose(s, group); animateHero(heroBatch.rig, group, pose, time);
      let p = group.p;
      const combat = group.state === 'clear' ? 1 : group.recovery > 0 ? group.recovery / group.recoveryDuration : 0;
      if(combat&&group.heading){const offset=unit(group.p.map((v,j)=>v-group.heading[j]*.24/radius*combat));if(isWalkable(offset,worldKey(s))&&canTraverse(group.p,offset,worldKey(s)))p=offset;}
      heroBatch.set(i, attachmentMatrix(p, 0, group.heading));
    }); heroBatch.flush();
    for (const town of towns.values()) town.flag.rotation.y = Math.sin(time * 3) * .08;
    const activeIds = new Set();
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
    renderer.render(scene, camera);canvas.dataset.renderer='three-webgl2';canvas.dataset.zoom=zoom.toFixed(2);canvas.dataset.drawCalls=String(renderer.info.render.calls);canvas.dataset.triangles=String(renderer.info.render.triangles);canvas.dataset.worldRadius=radius.toFixed(2);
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
    draw, event, pick, surfacePoint,
    isLand: p => state && isNavigable(p,worldKey(state)),
    rotate: (dx, dy) => { const sensitivity = Math.max(50, fitRadius * Math.sqrt(zoom)); yaw += dx / sensitivity; pitch = clamp(pitch + dy / sensitivity, -1.35, 1.35); },
    zoomBy: factor => { zoom = clamp(zoom * factor, .7, 14 * Math.sqrt(state ? mapScale(state.map) : 1)); },
    resetView: () => { yaw = 0; pitch = .18; zoom = 1; },
    stats: () => ({ calls: renderer.info.render.calls, triangles: renderer.info.render.triangles, geometries: renderer.info.memory.geometries, heroWorldHeight: .37, radius }),
    dispose: () => { disposeWorld(); heroBatch?.dispose(); renderer.dispose(); starsGeometry.dispose(); stars.material.dispose(); },
  };
};
