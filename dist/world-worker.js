import {generate} from './world-init.js';
self.onmessage=({data})=>self.postMessage(generate(data));
