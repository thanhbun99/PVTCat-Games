import * as T from 'three/webgpu';
import { WaterMesh } from 'three/addons/objects/WaterMesh.js';
import { positionGeometry,positionWorld,uniform,vec2,vec3,float,dot,sin,cos,mix,smoothstep,abs,clamp,texture,normalize,cameraPosition } from 'three/tsl';
import { COASTS,coastRadius,waterNormals } from './environment.js?v=0.7.0';

// Directions live in the water plane: world x,z = local x,-y.
// The same wave constants drive GPU displacement and approximate CPU buoyancy.
export const WAVES=[
  {x:.91,y:.42,l:15,a:.32,q:.60},
  {x:-.31,y:.95,l:8.4,a:.16,q:.50},
  {x:.62,y:-.78,l:5.7,a:.09,q:.42},
  {x:-.84,y:-.54,l:3.7,a:.04,q:.34}
].map(w=>({...w,k:Math.PI*2/w.l,omega:Math.sqrt(9.81*Math.PI*2/w.l)}));
export const SEA_LEVELS={calm:.32,normal:.80,rough:1.40};
function fade(x,z){const a=Math.max(0,Math.min(1,(Math.hypot(x,z)-70)/90));return 1-a*a*(3-2*a);}
export function waveAt(x,z,t,amount){
  let h=0;
  for(const w of WAVES)h+=w.a*Math.sin(w.k*(x*w.x-z*w.y)-w.omega*t);
  return h*amount*fade(x,z);
}
function makeShore(){
  const n=512,extent=180,bytes=new Uint8Array(n*n*4);
  for(let iy=0;iy<n;iy++)for(let ix=0;ix<n;ix++){
    const x=(ix+.5)/n*extent*2-extent,z=(iy+.5)/n*extent*2-extent;let d=12;
    for(let j=0;j<COASTS.length;j++){
      const [cx,cz,r]=COASTS[j],dx=x-cx,dz=z-cz,dist=Math.hypot(dx,dz);
      if(dist-r*1.215>=d)continue;
      d=Math.min(d,dist-coastRadius(r,j+4,Math.atan2(dz,dx))*.975);
    }
    const value=Math.round(Math.max(0,Math.min(1,(d+4)/16))*65535),i=(iy*n+ix)*4;
    bytes[i]=value>>>8;bytes[i+1]=value&255;bytes[i+3]=255;
  }
  const t=new T.DataTexture(bytes,n,n,T.RGBAFormat,T.UnsignedByteType);t.minFilter=t.magFilter=T.LinearFilter;t.wrapS=t.wrapT=T.ClampToEdgeWrapping;t.colorSpace=T.NoColorSpace;t.needsUpdate=true;return t;
}
function geometry(n){
  const g=new T.PlaneGeometry(2000,2000,n,n),p=g.attributes.position;
  function stretch(x){const u=Math.abs(x)/1000;return Math.sign(x)*(u<=.72?u/.72*78:78+922*((u-.72)/.28)**2);}
  for(let i=0;i<p.count;i++)p.setXYZ(i,stretch(p.getX(i)),stretch(p.getY(i)),0);
  p.needsUpdate=true;g.computeBoundingSphere();return g;
}
export function createOcean(scene){
  const clock=uniform(0),strength=uniform(SEA_LEVELS.normal),detail=uniform(.65),shore=makeShore();
  const water=new WaterMesh(geometry(192),{waterNormals:waterNormals(),sunDirection:new T.Vector3(),sunColor:0xffffff,waterColor:0x146370,distortionScale:1.4,size:4.7,resolutionScale:.5});
  water.rotation.x=-Math.PI/2;water.frustumCulled=false;scene.add(water);
  const p=positionGeometry.xy;
  let displacement=vec3(0,0,0);
  for(const w of WAVES){
    const phase=dot(p,vec2(w.x,w.y)).mul(w.k).sub(clock.mul(w.omega));
    const a=cos(phase).mul(w.a*w.q);
    displacement=displacement.add(vec3(a.mul(w.x),a.mul(w.y),sin(phase).mul(w.a)));
  }
  const attenuation=float(1).sub(smoothstep(70,160,p.length()));
  water.material.positionNode=positionGeometry.add(displacement.mul(strength).mul(attenuation));
  // WaterMesh still reflects about its mean plane. Mix the reflection with
  // near-shore scatter and whitecaps rather than claiming exact curved mirrors.
  const reflectColor=water.material.colorNode;
  const uv=positionWorld.xz.mul(1/360).add(.5),encoded=texture(shore,uv).rg;
  const distance=dot(encoded,vec2(65280/65535,255/65535)).mul(16).sub(4);
  const shallow=float(1).sub(smoothstep(.15,10,distance));
  const breakup=sin(positionWorld.x.mul(4.7).add(positionWorld.z.mul(2.9)).add(clock.mul(1.7))).mul(.5).add(.5);
  const pulse=sin(clock.mul(1.7).add(positionWorld.x.mul(.12)).add(positionWorld.z.mul(.20))).mul(.23);
  const coastFoam=float(1).sub(smoothstep(.10,.65,abs(distance.sub(.45).add(pulse)))).mul(smoothstep(.05,.46,breakup)).mul(smoothstep(-.4,.15,distance));
  const crest=smoothstep(.22,.40,positionWorld.y.div(strength.add(.15))).mul(smoothstep(.4,.96,breakup)).mul(detail).mul(.45);
  const nearColor=mix(water.waterColor.mul(1.20),vec3(.11,.29,.23),shallow.mul(.75));
  const angle=normalize(cameraPosition.sub(positionWorld)).y;
  const base=mix(reflectColor.rgb,nearColor,clamp(shallow.mul(.47).add(smoothstep(.08,.8,angle).mul(.13)),0,.70));
  water.material.colorNode=mix(base,vec3(.77,.85,.82),clamp(coastFoam.mul(.84).add(crest),0,.87));
  let amount=SEA_LEVELS.normal,q='medium';
  return {water,
    update(t){clock.value=t;},
    setWaves(mode){amount=SEA_LEVELS[mode]??SEA_LEVELS.normal;strength.value=amount;},
    height(x,z,t){return waveAt(x,z,t,amount);},
    setQuality(level){if(q===level)return;q=level;const old=water.geometry;water.geometry=geometry(level==='high'?256:level==='low'?112:192);old.dispose();detail.value=level==='high'?1:level==='medium'?.65:.25;water.resolutionScale=level==='high'?.7:level==='low'?.25:.5;},
  };
}
