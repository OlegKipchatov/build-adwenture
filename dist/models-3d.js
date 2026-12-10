import * as THREE from './vendor/three.module.js';

// Model dimensions are world units. They never depend on viewport, zoom or combat state.
export const MODEL_SIZE = Object.freeze({ heroHeight: .37, treeHeight: .372, houseHeight: .49 });
// Rounded primitive keeps original bounds while softening edges and lighting.
const roundedBox = () => {
  const geo = new THREE.BoxGeometry(1, 1, 1, 4, 4, 4), p = geo.attributes.position, n = geo.attributes.normal;
  const v = new THREE.Vector3(), core = new THREE.Vector3(), delta = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i); core.copy(v).clampScalar(-.4, .4);
    delta.copy(v).sub(core).normalize(); v.copy(core).addScaledVector(delta, .1);
    p.setXYZ(i, v.x, v.y, v.z); n.setXYZ(i, delta.x, delta.y, delta.z);
  }
  return geo;
};
const geometry = {
  box: roundedBox(),
  paver: new THREE.BoxGeometry(1, 1, 1),
  foliage: new THREE.SphereGeometry(1, 10, 7),
  blade: new THREE.ConeGeometry(1, 1, 6),
  sphere: new THREE.SphereGeometry(1, 16, 10),
  rock: new THREE.SphereGeometry(1, 12, 8),
  cylinder: new THREE.CylinderGeometry(1, 1, 1, 16),
  cone: new THREE.ConeGeometry(1, 1, 20),
  roof: new THREE.ConeGeometry(1, 1, 4),
};
const materials = new Map();
const material = (color, emissive = 0x000000) => {
  const key = color + ':' + emissive;
  if (!materials.has(key)) materials.set(key, new THREE.MeshStandardMaterial({ color, emissive, emissiveIntensity: .35, roughness: .88, flatShading: false }));
  return materials.get(key);
};
const part = (parent, shape, color, position, scale, rotation = [0, 0, 0], emissive) => {
  const mesh = new THREE.Mesh(geometry[shape], material(color, emissive));
  mesh.position.set(...position); mesh.scale.set(...scale); mesh.rotation.set(...rotation);
  parent.add(mesh); return mesh;
};
const joint = (parent, position) => {
  const group = new THREE.Group(); group.position.set(...position); parent.add(group); return group;
};
const eyes = (parent, y, z, spacing = .022, color = 0x152527) => {
  for (const side of [-1, 1]) part(parent, 'sphere', color, [side * spacing, y, z], [.009, .011, .006]);
};

export const createHeroRig = () => {
  const root = new THREE.Group(), torso = joint(root, [0, .185, 0]);
  part(torso, 'box', 0xcea969, [0, .012, 0], [.12, .13, .075]);
  part(torso, 'box', 0x4a6155, [0, -.046, 0], [.13, .023, .087]);
  const head = joint(torso, [0, .117, 0]);
  part(head, 'sphere', 0xe9c5a0, [0, 0, 0], [.052, .056, .049]);
  part(head, 'sphere', 0x91a6a0, [0, .027, -.003], [.059, .037, .055]);
  part(head, 'box', 0xb4c4b8, [0, .009, .049], [.113, .018, .013]);
  eyes(head, -.005, .045);
  const leftArm = joint(torso, [-.086, .055, 0]), rightArm = joint(torso, [.086, .055, 0]);
  for (const arm of [leftArm, rightArm]) {
    part(arm, 'box', 0xc6a267, [0, -.045, 0], [.035, .09, .038]);
    part(arm, 'sphere', 0xe9c5a0, [0, -.102, 0], [.022, .023, .022]);
  }
  const sword = joint(rightArm, [0, -.105, 0]);
  part(sword, 'cylinder', 0x776044, [0, .016, 0], [.009, .045, .009]);
  part(sword, 'box', 0xdcbf79, [0, .04, 0], [.071, .013, .018]);
  part(sword, 'box', 0xe2e8de, [0, .145, 0], [.026, .2, .009]);
  part(sword, 'cone', 0xe2e8de, [0, .255, 0], [.015, .034, .006]);
  const leftLeg = joint(root, [-.038, .13, 0]), rightLeg = joint(root, [.038, .13, 0]);
  for (const leg of [leftLeg, rightLeg]) {
    part(leg, 'box', 0x405853, [0, -.048, 0], [.043, .096, .043]);
    part(leg, 'box', 0x35443d, [0, -.107, .016], [.05, .033, .071]);
  }
  const bag = joint(torso, [-.096, -.014, -.045]);
  part(bag, 'sphere', 0xb18a50, [0, -.025, 0], [.056, .066, .047]);
  part(bag, 'cylinder', 0x745a38, [0, .035, 0], [.027, .018, .023]);
  part(bag, 'box', 0xe0c47e, [0, -.012, .043], [.017, .024, .007]);
  return { root, torso, head, leftArm, rightArm, leftLeg, rightLeg, sword, bag };
};

export const animateHero = (rig, group, pose, time) => {
  const running = (group.state === 'out' || group.state === 'return') && !(group.recovery > 0);
  const gait = (group.gait || 0) * 35, stride = running ? Math.sin(gait) : 0;
  rig.leftLeg.rotation.x = stride * .65; rig.rightLeg.rotation.x = -stride * .65;
  rig.leftArm.rotation.x = -stride * .5; rig.rightArm.rotation.x = stride * .4 - .3;
  rig.torso.position.y = .185 + (running ? Math.abs(Math.cos(gait)) * .012 : Math.sin(time * 2) * .002);
  rig.torso.rotation.set(0, 0, 0); rig.sword.rotation.x = .35 - rig.rightArm.rotation.x;
  if (pose.phase === 'windup') {
    const armStart=pose.first===false?-.6:-.3,bladeStart=pose.first===false?1.65:.35;
    rig.rightArm.rotation.x=armStart+(-2.4-armStart)*pose.progress;
    rig.sword.rotation.x=(bladeStart+(-.9-bladeStart)*pose.progress)-rig.rightArm.rotation.x;
    rig.torso.rotation.y=(pose.first === false ? .22 : 0)*(1-pose.progress)-.18*pose.progress;
    rig.torso.rotation.x=(pose.first === false ? .12 : 0)*(1-pose.progress);
  } else if (pose.phase === 'swing') {
    const t = pose.progress * pose.progress;
    rig.rightArm.rotation.x = -2.4 + 1.8 * t;
    rig.sword.rotation.x = (-.9 + 2.55 * t) - rig.rightArm.rotation.x;
    rig.torso.rotation.y = -.18 + .4 * t; rig.torso.rotation.x = .12 * t;
  } else if (pose.phase === 'recovery') {
    rig.rightArm.rotation.x = -.6 + .3 * pose.progress;
    rig.sword.rotation.x = (1.65 - 1.3 * pose.progress) - rig.rightArm.rotation.x;
    rig.torso.rotation.x = .12 * (1 - pose.progress);
  }
  rig.bag.scale.setScalar(group.carried > 0 ? 1 : 0);
  rig.bag.rotation.z = running ? Math.sin(gait + .8) * .12 : 0;
};

export const createMonsterRig = skin => {
  const root = new THREE.Group(), body = joint(root, [0, 0, 0]), limbs = [], wings = [];
  if (skin === 0) {
    part(body, 'sphere', 0x8dbd70, [0, .09, 0], [.125, .105, .11]);
    part(body, 'sphere', 0xc8dc8f, [-.035, .14, .06], [.022, .015, .01]); eyes(body, .105, .1, .034);
  } else if (skin === 1) {
    part(body, 'sphere', 0xe1dcc3, [0, .24, 0], [.063, .067, .055]); eyes(body, .245, .05, .025);
    part(body, 'box', 0xc4c8ad, [0, .14, 0], [.028, .12, .027]);
    for (let i = 0; i < 3; i++) part(body, 'box', 0xdedbc3, [0, .16 + i * .025, .009], [.095 - i * .008, .012, .029]);
    for (const side of [-1, 1]) {
      const arm = joint(body, [side * .065, .18, 0]); part(arm, 'box', 0xdedbc3, [0, -.05, 0], [.02, .1, .02]); limbs.push(arm);
      const leg = joint(body, [side * .028, .09, 0]); part(leg, 'box', 0xdedbc3, [0, -.04, 0], [.022, .085, .022]); limbs.push(leg);
    }
  } else if (skin === 2) {
    part(body, 'cylinder', 0x956a46, [0, .105, 0], [.073, .14, .064]);
    part(body, 'sphere', 0x8fa75c, [0, .22, 0], [.07, .065, .064]); eyes(body, .222, .058, .026);
    for (const side of [-1, 1]) {
      part(body, 'cone', 0x8fa75c, [side * .08, .235, 0], [.033, .09, .018], [0, 0, -side * 1.1]);
      const leg = joint(body, [side * .036, .07, 0]); part(leg, 'box', 0x536343, [0, -.032, .006], [.03, .065, .04]); limbs.push(leg);
    }
    const arm = joint(body, [.084, .15, 0]); part(arm, 'box', 0x8fa75c, [0, -.041, 0], [.027, .08, .03]);
    part(arm, 'cylinder', 0x735239, [0, -.04, .045], [.025, .14, .024], [.4, 0, 0]); limbs.push(arm);
  } else if (skin === 3) {
    part(body, 'sphere', 0x9879b4, [0, .16, 0], [.055, .074, .04]); eyes(body, .19, .036, .021, 0xedcc88);
    for (const side of [-1, 1]) {
      part(body, 'cone', 0x9879b4, [side * .03, .245, 0], [.022, .07, .017]);
      const wing = joint(body, [side * .04, .17, 0]);
      part(wing, 'roof', 0xae91c2, [side * .075, -.005, 0], [.11, .018, .1], [Math.PI / 2, 0, side * .35]); wings.push(wing);
    }
  } else if (skin === 4) {
    part(body, 'sphere', 0x9d738c, [0, .09, -.03], [.083, .065, .1]);
    part(body, 'sphere', 0xb18a9a, [0, .07, .07], [.055, .045, .06]); eyes(body, .088, .122, .022, 0xebcc9b);
    for (const side of [-1, 1]) for (let i = 0; i < 4; i++) {
      const leg = joint(body, [side * .055, .095, -.075 + i * .046]);
      part(leg, 'cylinder', 0x9d738c, [side * .046, -.012, 0], [.009, .11, .009], [0, 0, side * 1.25]);
      part(leg, 'cylinder', 0xad8a9c, [side * .095, -.053, .005], [.008, .095, .008], [0, 0, side * .25]); limbs.push(leg);
    }
  } else {
    part(body, 'rock', 0x92a59b, [0, .16, 0], [.12, .15, .076]);
    part(body, 'box', 0xb0baaa, [0, .31, 0], [.12, .1, .1]); eyes(body, .315, .052, .026, 0xbde5da);
    part(body, 'rock', 0xc3e6cb, [0, .2, .072], [.022, .032, .015]);
    for (const side of [-1, 1]) {
      const arm = joint(body, [side * .12, .22, 0]); part(arm, 'box', 0x82968e, [0, -.065, 0], [.06, .13, .065]); limbs.push(arm);
      part(body, 'box', 0x82968e, [side * .05, .045, .006], [.07, .09, .075]);
    }
  }
  return { root, body, limbs, wings, skin };
};

export const animateMonster = (rig, time, fighting, hitAge, deathAge) => {
  const bob = Math.sin(time * (rig.skin === 3 ? 5 : 2.5)) * (rig.skin === 3 ? .025 : .003);
  rig.body.position.set(0, bob, fighting ? Math.sin(time * 3.5) * .012 : 0);
  rig.body.rotation.set(0, 0, 0); rig.body.scale.set(1, 1, 1);
  if (rig.skin === 0) rig.body.scale.set(1 + Math.sin(time * 3) * .04, 1 - Math.sin(time * 3) * .05, 1);
  rig.limbs.forEach((limb, i) => { limb.rotation.x = Math.sin(time * (fighting ? 7 : 2) + i * 1.4) * (fighting ? .45 : .07); });
  rig.wings.forEach((wing, i) => { wing.rotation.z = Math.sin(time * 9) * .55 * (i ? -1 : 1); });
  if (hitAge >= 0 && hitAge < .25) {
    const recoil = Math.sin(hitAge / .25 * Math.PI);
    rig.body.position.z -= recoil * .045; rig.body.rotation.x = -recoil * .25;
  }
  if (deathAge >= 0) {
    rig.body.rotation.z = Math.min(1, deathAge / .4) * 1.2;
    rig.body.scale.multiplyScalar(Math.max(0, 1 - deathAge / .45));
  }
};

// Hierarchical geometry is evaluated on the CPU, then sent as instanced transforms.
// A world with 1800 enemies uses the same number of draw calls as one with 180.
export const createRigBatch = (rig, capacity, parent, castShadow = false) => {
  const leaves = []; rig.root.traverse(node => { if (node.isMesh) leaves.push(node); });
  const meshes = leaves.map(leaf => {
    const batch = new THREE.InstancedMesh(leaf.geometry, leaf.material, Math.max(1, capacity));
    batch.instanceMatrix.setUsage(THREE.DynamicDrawUsage); batch.count = capacity; batch.frustumCulled = false;
    batch.castShadow = castShadow; batch.receiveShadow = true; parent.add(batch); return batch;
  });
  const combined = new THREE.Matrix4(), white = new THREE.Color(1, 1, 1), flash = new THREE.Color(2.4, 2.1, 1.7);
  return {
    rig, meshes,
    set: (index, matrix, highlighted = false) => {
      rig.root.updateMatrixWorld(true);
      leaves.forEach((leaf, i) => { combined.multiplyMatrices(matrix, leaf.matrixWorld); meshes[i].setMatrixAt(index, combined); meshes[i].setColorAt(index, highlighted ? flash : white); });
    },
    flush: () => { meshes.forEach(mesh => { mesh.instanceMatrix.needsUpdate = true; if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true; }); },
    dispose: () => { meshes.forEach(mesh => { parent.remove(mesh); mesh.dispose(); }); },
  };
};

export const createTownModel = () => {
  const root = new THREE.Group();
  part(root, 'cylinder', 0xbaa77c, [0, .014, 0], [.32, .03, .28]);
  for (const [x, z, h] of [[-.14, .04, .21], [.13, .09, .18], [.02, -.12, .28]]) {
    part(root, 'box', 0xdbcda5, [x, h / 2, z], [.17, h, .16]);
    part(root, 'roof', 0xb06e4c, [x, h + .09, z], [.15, .18, .15], [0, Math.PI / 4, 0]);
    part(root, 'box', 0x75624b, [x, .045, z + .083], [.04, .09, .009]);
    part(root, 'box', 0xe5c77a, [x + .043, h * .65, z + .084], [.025, .03, .01]);
  }
  part(root, 'cylinder', 0x8d7854, [.29, .28, -.02], [.009, .55, .009]);
  const flag = part(root, 'box', 0xe5c77a, [.355, .49, -.02], [.13, .067, .012]);
  return { root, flag };
};

export const sharedGeometry = geometry;
export const modelMaterial = material;
