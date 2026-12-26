// Real PBR ground textures, served with the game. A procedural fallback is retained.
const KINDS=['grass','road'],MAPS=['color','normal','roughness'];
export function validateTerrain(m){
 if(m?.schema!==1||!m.surfaces||Object.keys(m.surfaces).length!==2)throw Error('Terrain manifest');
 let bytes=0;
 for(const k of KINDS){const s=m.surfaces[k];if(s?.license!=='CC0-1.0'||!Number.isFinite(s.metres)||s.metres<.5||s.metres>5||!s.maps||Object.keys(s.maps).length!==3)throw Error('Terrain material');
  for(const name of MAPS){const e=s.maps[name];if(e?.file!==k+'-'+name+'.jpg'||!Number.isInteger(e.bytes)||e.bytes<=0||e.bytes>2*1048576||!/^[a-f0-9]{64}$/.test(e.sha256||''))throw Error('Terrain map');bytes+=e.bytes;}
 }
 if(bytes>6*1048576)throw Error('Terrain budget');return m.surfaces;
}
async function request(url,limit){const ctl=new AbortController(),timer=setTimeout(()=>ctl.abort(),12000);try{const r=await fetch(url,{signal:ctl.signal});if(!r.ok)throw Error('HTTP '+r.status);const n=Number(r.headers.get('content-length'));if(n>limit)throw Error('Terrain size');const b=await r.arrayBuffer();if(b.byteLength>limit)throw Error('Terrain size');return b;}finally{clearTimeout(timer);}}
export async function loadTerrain(T){
 const created=[];
 try{
  const base=new URL('./assets/living/terrain/',import.meta.url),m=JSON.parse(new TextDecoder().decode(await request(new URL('manifest.json',base),16384))),surfaces=validateTerrain(m),textures={};
  for(const kind of KINDS){textures[kind]={metres:surfaces[kind].metres};
   for(const name of MAPS){const e=surfaces[kind].maps[name],b=await request(new URL(e.file,base),e.bytes);if(b.byteLength!==e.bytes)throw Error('Terrain byte mismatch');
    const blob=new Blob([b],{type:'image/jpeg'}),uri=URL.createObjectURL(blob);
    try{const t=await new T.TextureLoader().loadAsync(uri);created.push(t);if(t.image.width!==1024||t.image.height!==1024)throw Error('Expected 1K map');
     t.wrapS=t.wrapT=T.RepeatWrapping;t.colorSpace=name==='color'?T.SRGBColorSpace:T.NoColorSpace;t.needsUpdate=true;textures[kind][name]=t;
    }finally{URL.revokeObjectURL(uri);}
   }
  }
  return {count:6,textures,all:created,sources:surfaces};
 }catch(e){created.forEach(t=>t.dispose());console.warn('Terrain PBR unavailable; fallback.',e);return {count:0,all:[]};}
}
export function applyTerrain(T,material,art,mask,macro){
 if(art?.count!==6)return false;
 const g=art.textures.grass,r=art.textures.road;
 material.map=g.color;material.normalMap=g.normal;material.roughnessMap=g.roughness;
 material.bumpMap=null;material.roughness=1;material.normalScale.set(.66,.66);
 const normalChunk=T.ShaderChunk.normal_fragment_maps.replace(/texture2D\(\s*normalMap\s*,\s*vNormalMapUv\s*\)/g,'mix(texture2D(normalMap,tlGrassUV()),texture2D(tlRoadNormal,tlRoadUV()),tlBlend())');
 const roughChunk=T.ShaderChunk.roughnessmap_fragment.replace(/texture2D\(\s*roughnessMap\s*,\s*vRoughnessMapUv\s*\)/g,'mix(texture2D(roughnessMap,tlGrassUV()),texture2D(tlRoadRough,tlRoadUV()),tlBlend())');
 if(normalChunk===T.ShaderChunk.normal_fragment_maps||roughChunk===T.ShaderChunk.roughnessmap_fragment)throw Error('Unsupported terrain shader chunks');
 material.onBeforeCompile=shader=>{
  Object.assign(shader.uniforms,{tlMask:{value:mask},tlMacro:{value:macro},tlRoadColor:{value:r.color},tlRoadNormal:{value:r.normal},tlRoadRough:{value:r.roughness},tlGrassScale:{value:g.metres},tlRoadScale:{value:r.metres}});
  shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nvarying vec2 vTLPosition; varying vec2 vTLUV;').replace('#include <begin_vertex>','#include <begin_vertex>\nvTLPosition=position.xz; vTLUV=uv;');
  shader.fragmentShader=shader.fragmentShader.replace('#include <common>',String.raw`#include <common>
varying vec2 vTLPosition; varying vec2 vTLUV;
uniform sampler2D tlMask,tlMacro,tlRoadColor,tlRoadNormal,tlRoadRough;
uniform float tlGrassScale,tlRoadScale;
vec2 tlGrassUV(){return vec2(vTLPosition.x,-vTLPosition.y)/tlGrassScale;}
vec2 tlRoadUV(){return vec2(vTLPosition.x,-vTLPosition.y)/tlRoadScale;}
float tlBlend(){float a=texture2D(tlMask,vTLUV).r;float edge=sin(vTLPosition.x*7.9)*sin(vTLPosition.y*8.6);return smoothstep(.08,.92,clamp(a+edge*.15*a*(1.-a)*4.,0.,1.));}
`).replace('#include <map_fragment>',String.raw`vec4 meadow=texture2D(map,tlGrassUV());
vec4 track=texture2D(tlRoadColor,tlRoadUV());
float macroShade=mix(.78,1.18,texture2D(tlMacro,vTLUV).r);
diffuseColor*=mix(meadow*vec4(vec3(macroShade),1.),track,tlBlend());`).replace('#include <normal_fragment_maps>',normalChunk).replace('#include <roughnessmap_fragment>',roughChunk);
 };
 material.customProgramCacheKey=()=> 'thanh-lang-pbr-ground-053';
 material.needsUpdate=true;return true;
}
