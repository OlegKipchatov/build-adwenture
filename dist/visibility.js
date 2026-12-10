import * as T from './vendor/three.module.js';

// Conservative test against the tangent cone of the opaque planet core.
export const createView=()=>{
  const frustum=new T.Frustum(),clip=new T.Matrix4(),axis=new T.Vector3(),sphere=new T.Sphere();
  let distance,core,sine,cosine,focal;
  const update=(camera,globe,radius,height)=>{
    clip.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse).multiply(globe.matrixWorld);
    frustum.setFromProjectionMatrix(clip);
    axis.set(0,0,1).transformDirection(globe.matrixWorld.clone().invert());
    distance=camera.position.length();
    core=radius*.998-.04;
    sine=core/distance;
    cosine=Math.sqrt(1-sine*sine);
    focal=height*camera.projectionMatrix.elements[5]/2;
  };
  const visible=(center,r)=>{
    sphere.center.copy(center);
    sphere.radius=r;
    if(!frustum.intersectsSphere(sphere))return false;
    const z=center.dot(axis);
    if(z+r>=core*sine)return true;
    const side=Math.sqrt(Math.max(0,center.lengthSq()-z*z));
    return side*cosine+r>=(distance-z)*sine;
  };
  const pixels=(center,size)=>focal*size/Math.max(.05,distance-center.dot(axis));
  return {update,visible,pixels};
};

export const level=(px,previous)=>{
  const thresholds=[100,40,15,3];
  let lod=previous??0;
  while(lod<4&&px<thresholds[lod]*(previous==null?1:.9))lod++;
  while(lod>0&&px>=thresholds[lod-1]*(previous==null?1:1.1))lod--;
  return lod;
};

const key=(x,y,z)=>Math.floor(x)+','+Math.floor(y)+','+Math.floor(z);
export const partition=items=>{
  const cells=new Map();
  for(const item of items){
    const {x,y,z}=item.center,k=key(x,y,z);
    if(!cells.has(k))cells.set(k,{items:[],center:new T.Vector3(Math.floor(x)+.5,Math.floor(y)+.5,Math.floor(z)+.5),radius:0});
    const cell=cells.get(k);
    cell.items.push(item);
    cell.radius=Math.max(cell.radius,cell.center.distanceTo(item.center)+item.radius);
  }
  return [...cells.values()];
};

// Keep exact edge vertices for roads, coastlines and picking. Compact only indices.
export const surfaceChunks=geometry=>{
  const pos=geometry.attributes.position,index=geometry.index;
  if(!index)return null;
  // Collapse alternating interior vertices only on smooth patches. A single
  // decision per vertex is shared by every triangle touching that vertex.
  const stride=geometry.type==='SphereGeometry'?geometry.parameters.widthSegments+1:0;
  const remap=new Map(),mid=new T.Vector3(),v=new T.Vector3(),end=new T.Vector3();
  if(stride)for(let y=3;y<geometry.parameters.heightSegments-2;y+=2){
    for(let x=1;x<stride-1;x+=2){
      const i=y*stride+x;
      v.fromBufferAttribute(pos,i);
      mid.fromBufferAttribute(pos,i-1).lerp(end.fromBufferAttribute(pos,i+1),.5);
      if(mid.distanceToSquared(v)<.000001)remap.set(i,i-1);
    }
  }
  const groups=new Map(),a=new T.Vector3(),b=new T.Vector3(),c=new T.Vector3();
  for(let i=0;i<index.count;i+=3){
    a.fromBufferAttribute(pos,index.array[i]);
    b.fromBufferAttribute(pos,index.array[i+1]);
    c.fromBufferAttribute(pos,index.array[i+2]);
    const k=key(a.x,a.y,a.z);
    if(!groups.has(k))groups.set(k,{box:new T.Box3(),ids:[]});
    const g=groups.get(k);
    g.box.expandByPoint(a).expandByPoint(b).expandByPoint(c);
    g.ids.push(index.array[i],index.array[i+1],index.array[i+2]);
  }
  const chunks=Array.from(groups.values(),g=>({bounds:g.box.getBoundingSphere(new T.Sphere()),ids:new index.array.constructor(g.ids)}));
  index.setUsage(T.DynamicDrawUsage);
  const replacements=new Map();
  return view=>{
    if(remap.size&&view.pixels){
      for(const [i,target] of remap){
        v.fromBufferAttribute(pos,i);
        const size=view.pixels(v,.1);
        if(size<7)replacements.set(i,target);
        else if(size>9)replacements.delete(i);
      }
    }
    let n=0;
    for(const {bounds,ids} of chunks){
      if(!view.visible(bounds.center,bounds.radius))continue;
      if(!replacements.size){
        index.array.set(ids,n);
        n+=ids.length;
        continue;
      }
      for(let j=0;j<ids.length;j+=3){
        const x=replacements.get(ids[j])??ids[j],y=replacements.get(ids[j+1])??ids[j+1],z=replacements.get(ids[j+2])??ids[j+2];
        if(x===y||x===z||y===z)continue;
        index.array[n++]=x;index.array[n++]=y;index.array[n++]=z;
      }
    }
    geometry.setDrawRange(0,n);
    index.clearUpdateRanges();
    if(n){index.addUpdateRange(0,n);index.needsUpdate=true;}
    return n;
  };
};
