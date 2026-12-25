import * as T from 'three/webgpu';
import { WaterMesh } from 'three/addons/objects/WaterMesh.js';
import { positionGeometry,positionWorld,uniform,vec2,vec3,float,dot,sin,cos,mix,smoothstep,abs,clamp,texture,normalize,cameraPosition } from 'three/tsl';
import { COASTS,coastRadius,waterNormals,foamNoise } from './environment.js?v=0.8.1';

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
      const [cx,cz,r]=COASTS[j],dx=x-cx,dz=z-cz,bound=r*1.215+d;
      if(bound<=0||Math.abs(dx)>=bound||Math.abs(dz)>=bound||dx*dx+dz*dz>=bound*bound)continue;
      const dist=Math.sqrt(dx*dx+dz*dz);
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
  const clock=uniform(0),strength=uniform(SEA_LEVELS.normal),detail=uniform(.65),shore=makeShore(),noise=foamNoise();
  const haze=uniform(new T.Color('#7699a2'));
  const water=new WaterMesh(geometry(192),{waterNormals:waterNormals(),sunDirection:new T.Vector3(),sunColor:0xffffff,waterColor:0x146370,distortionScale:.7,size:2.8,resolutionScale:.5});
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
  const coord=positionWorld.xz;
  // Two independent spatial scales and motion directions break up foam.
  const n1=texture(noise,coord.mul(.052).add(vec2(clock.mul(.009),clock.mul(-.005)))).r;
  const n2=texture(noise,coord.mul(.173).add(vec2(clock.mul(-.016),clock.mul(.013)))).g;
  const breakup=n1.mul(.66).add(n2.mul(.34));
  const pulse=n1.sub(.5).mul(.85).add(sin(clock.mul(1.2)).mul(.12));
  const coastBand=float(1).sub(smoothstep(.07,.82,abs(distance.sub(.52).add(pulse))));
  const coastFoam=coastBand.mul(smoothstep(.33,.69,breakup)).mul(smoothstep(-.35,.14,distance));
  const viewDist=cameraPosition.sub(positionWorld).length();
  const foamFade=float(1).sub(smoothstep(35,100,viewDist));
  const crest=smoothstep(.32,.55,positionWorld.y.div(strength.add(.15))).mul(smoothstep(.50,.73,breakup)).mul(detail).mul(foamFade).mul(.36);
  const nearColor=mix(water.waterColor.mul(1.55),vec3(.055,.24,.20),shallow.mul(.76));
  const angle=normalize(cameraPosition.sub(positionWorld)).y;
  // Cap mirror dominance at all angles. Fade fine detail at the horizon.
  const blend=clamp(float(.31).add(shallow.mul(.30)).add(smoothstep(.03,.85,angle).mul(.23)),.31,.84);
  const base=mix(reflectColor.rgb,nearColor,blend);
  const foam=clamp(coastFoam.mul(.66).add(crest),0,.68);
  const waterColor=mix(base,vec3(.62,.73,.68),foam);
  water.material.colorNode=mix(waterColor,haze,smoothstep(88,230,viewDist).mul(.88));
  let amount=SEA_LEVELS.normal,q='medium';
  return {water,
    update(t){clock.value=t;},
    setHaze(color){haze.value.set(color);},
    setWaves(mode){amount=SEA_LEVELS[mode]??SEA_LEVELS.normal;strength.value=amount;},
    height(x,z,t){return waveAt(x,z,t,amount);},
    setQuality(level){if(q===level)return;q=level;const old=water.geometry;water.geometry=geometry(level==='high'?256:level==='low'?112:192);old.dispose();detail.value=level==='high'?1:level==='medium'?.65:.25;water.resolutionScale=level==='high'?.7:level==='low'?.25:.5;},
  };
}
