import { mkdir, copyFile } from 'node:fs/promises';
const target = new URL('../dist/vendor/', import.meta.url);
await mkdir(target, { recursive: true });
for (const name of ['three.module.js', 'three.core.js']) {
  await copyFile(new URL('../node_modules/three/build/' + name, import.meta.url), new URL(name, target));
}
await copyFile(new URL('../node_modules/three/LICENSE', import.meta.url), new URL('THREE-LICENSE.txt', target));
console.log('Three.js ready in dist/vendor');
