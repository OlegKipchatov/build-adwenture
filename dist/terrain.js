// Shared deterministic terrain rules for rendering, spawning, placement and routing.
export const SEA_LEVEL = -.02;
export const TREE_SCALE = .6;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const normalize = p => { const length = Math.hypot(...p); return p.map(v => v / length); };
const mountainSeeds = [[-.58,.52,.62],[.54,-.48,.68],[.77,.6,-.22],[-.35,-.65,-.67],[-.77,.08,-.63],[.11,.82,-.56],[.2,-.92,.34]].map(normalize);
export const mountainInfluence = (p, map) => {
  const angle=(map-1)*.43,c=Math.cos(angle),s=Math.sin(angle);let peak=0;
  for(const seed of mountainSeeds){const x=seed[0]*c+seed[2]*s,z=-seed[0]*s+seed[2]*c;
    const dot=p[0]*x+p[1]*seed[1]+p[2]*z;
    const t=clamp((dot-Math.cos(.3))/(1-Math.cos(.3)),0,1);peak=Math.max(peak,t*t*(3-2*t));
  }
  return peak;
};
export const terrainHeight = (p, map) => {
  const low=.025+.13*(Math.sin(p[0]*6+map)*.46+Math.cos(p[1]*8-p[2]*4)*.33+Math.sin(p[2]*9+p[0]*5)*.21);
  return low+.82*Math.pow(mountainInfluence(p,map),1.25);
};
export const terrainType = (p,map) => mountainInfluence(p,map)>.04?'mountain':terrainHeight(p,map)<SEA_LEVEL?'water':'land';
// Clearance prevents narrow shoreline or foothill edges from clipping the models.
export const isWalkable = (p,map) => mountainInfluence(p,map)<=.02&&terrainHeight(p,map)>=0;
