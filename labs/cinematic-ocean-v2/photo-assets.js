import * as T from 'three/webgpu';

// CC0 photoscanned materials; no live catalog/API requests or credentials.
// Direct, fixed 1K files. The scene remains usable if the host/CORS fails.
const BASE='https://dl.polyhaven.org/file/ph-assets/Textures/png/1k/';
const MATERIALS={wood:'wood_planks',rock:'rock_01'};
const loader=new T.TextureLoader();
function load(url,srgb){
  return new Promise((resolve,reject)=>{
    let settled=false;
    const timeout=setTimeout(()=>{if(!settled){settled=true;reject(new Error('Texture timeout'));}},8000);
    loader.load(url,t=>{
      if(settled){t.dispose();return;}
      settled=true;clearTimeout(timeout);
      t.colorSpace=srgb?T.SRGBColorSpace:T.NoColorSpace;
      t.wrapS=t.wrapT=T.RepeatWrapping;t.magFilter=T.LinearFilter;t.minFilter=T.LinearMipmapLinearFilter;
      t.generateMipmaps=true;t.anisotropy=4;resolve(t);
    },undefined,error=>{if(!settled){settled=true;clearTimeout(timeout);reject(error);}});
  });
}
async function set(id){
  const prefix=BASE+id+'/'+id+'_';
  const results=await Promise.allSettled([load(prefix+'diff_1k.png',true),load(prefix+'nor_gl_1k.png',false),load(prefix+'arm_1k.png',false)]);
  if(results.some(r=>r.status==='rejected')){
    for(const r of results)if(r.status==='fulfilled')r.value.dispose();
    return null;
  }
  const [map,normalMap,roughnessMap]=results.map(r=>r.value);
  return {map,normalMap,roughnessMap};
}
export async function loadPhotoAssets(){
  const [wood,rock]=await Promise.all([set(MATERIALS.wood),set(MATERIALS.rock)]);
  return {wood,rock};
}
