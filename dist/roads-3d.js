import * as THREE from './vendor/three.module.js';
// Road vertices sit on the actual terrain triangles, not the analytic height above them.
export const terrainSurface=(p,geometry)=>{
  const width=geometry.parameters.widthSegments,height=geometry.parameters.heightSegments,positions=geometry.attributes.position;
  let phi=Math.atan2(p[2],-p[0]);if(phi<0)phi+=Math.PI*2;
  const u=phi/(Math.PI*2)*width,v=Math.acos(Math.max(-1,Math.min(1,p[1])))/Math.PI*height,x=Math.min(width-1,Math.floor(u)),y=Math.min(height-1,Math.floor(v)),stride=width+1;
  const ids=u-x>=v-y?[y*stride+x+1,y*stride+x,(y+1)*stride+x+1]:[y*stride+x,(y+1)*stride+x,(y+1)*stride+x+1];
  const a=new THREE.Vector3().fromBufferAttribute(positions,ids[0]),b=new THREE.Vector3().fromBufferAttribute(positions,ids[1]),c=new THREE.Vector3().fromBufferAttribute(positions,ids[2]),n=b.sub(a).cross(c.sub(a));
  const denominator=n.dot(new THREE.Vector3(...p));return Math.abs(denominator)>1e-12?n.dot(a)/denominator:a.length();
};
const roadMaterial=kind=>{
  const material=new THREE.MeshStandardMaterial({color:kind==='stone'?0x999887:0xa28e68,roughness:1,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-2,side:THREE.DoubleSide});
  material.forceSinglePass=true;
  material.onBeforeCompile=shader=>{
    shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nvarying vec2 roadUv;').replace('#include <begin_vertex>','#include <begin_vertex>\nroadUv=uv;');
    shader.fragmentShader=shader.fragmentShader.replace('#include <common>',`#include <common>
      varying vec2 roadUv;
      float roadHash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
    `).replace('#include <color_fragment>',`#include <color_fragment>
      float edge=min(roadUv.x,1.0-roadUv.x);
      float grain=roadHash(floor(roadUv*vec2(47.0,41.0)));
      ${kind==='stone'?`
        float row=floor(roadUv.y*2.7);
        vec2 cell=vec2(roadUv.x*3.1+mod(row,2.0)*.43,roadUv.y*2.7);
        vec2 f=fract(cell),g=min(f,1.0-f);
        float stone=smoothstep(.02,.085,min(g.x,g.y));
        float shade=.85+.16*roadHash(floor(cell));
        diffuseColor.rgb*=mix(.72,shade,stone)*( .98+grain*.04);
        diffuseColor.a*=smoothstep(0.0,.045,edge);
      `:`
        float verge=smoothstep(.015,.24,edge+(grain-.5)*.045);
        diffuseColor.rgb*=.94+grain*.11;
        diffuseColor.a*=verge*.86*smoothstep(0.0,1.3,roadUv.y);
      `}
    `);
  };
  material.customProgramCacheKey=()=>`terrain-road-${kind}`;return material;
};
export const createRoadMeshes=(roads,seed,radius,terrainGeometry)=>{
  const meshes=[];
  const junctions=new Set(roads.map(r=>r.junction));
  for(const road of roads){
    const width=road.kind==='stone'?.115:.062,vertices=[],normals=[],uv=[],indices=[];let length=0;
    // Collapse nearly collinear rows only when all five samples still hug the ground.
    const rows=[];
    road.points.forEach((p,i)=>{
      if(i)length+=Math.acos(Math.max(-1,Math.min(1,p.reduce((v,x,j)=>v+x*road.points[i-1][j],0))))*radius;
      const count=road.points.length-1,previous=road.points[road.closed?(i-1+count)%count:Math.max(0,i-1)],next=road.points[road.closed?(i+1)%count:Math.min(count,i+1)];
      const tangent=new THREE.Vector3(...next).sub(new THREE.Vector3(...previous)).normalize(),side=new THREE.Vector3().crossVectors(new THREE.Vector3(...p),tangent).normalize();
      // Subdivide across the width so the whole ribbon follows hills and valleys.
      const row=[];
      for(let j=0;j<=4;j++){
        const q=new THREE.Vector3(...p).addScaledVector(side,(j/4-.5)*width/radius).normalize(),r=terrainSurface(q.toArray(),terrainGeometry);
        row.push(q.multiplyScalar(r+.0015));
      }
      rows.push({row,p,length});
    });
    let last=0,count=0;
    const tmp=new THREE.Vector3();
    const fits=(start,end)=>{
      const from=rows[start],to=rows[end];
      if(to.length-from.length>.065)return false;
      for(let i=start+1;i<end;i++){
        if(road.closed&&junctions.has(i))return false;
        const t=(rows[i].length-from.length)/(to.length-from.length||1);
        for(let j=0;j<5;j++){
          tmp.lerpVectors(from.row[j],to.row[j],t);
          if(tmp.distanceToSquared(rows[i].row[j])>0.00000064)return false;
        }
      }
      return true;
    };
    for(let i=0;i<rows.length;i++){
      if(i&&i+1<rows.length&&i-last<8&&fits(last,i+1))continue;
      const row=rows[i];
      for(let j=0;j<5;j++){
        vertices.push(...row.row[j].toArray());
        normals.push(...tmp.copy(row.row[j]).normalize().toArray());
        uv.push(j/4,row.length/width);
        if(count&&j<4){const a=(count-1)*5+j,b=count*5+j;indices.push(a,b,a+1,a+1,b,b+1);}
      }
      last=i;
      count++;
    }
    const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));geometry.setAttribute('normal',new THREE.Float32BufferAttribute(normals,3));geometry.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));geometry.setIndex(indices);
    const mesh=new THREE.Mesh(geometry,roadMaterial(road.kind));mesh.receiveShadow=true;mesh.renderOrder=road.kind==='stone'?4:3;mesh.userData.ownedGeometry=true;mesh.userData.ownedMaterial=true;meshes.push(mesh);
  }
  return meshes;
};
