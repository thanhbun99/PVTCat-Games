// Separate budget and fallback for living assets. Reuse shared Three.js loader version.
const names=['civil','guard','enemy','oak','pine'];
export function validateLiving(m){
 if(m?.schema!==1||!m.generator?.startsWith('Blender ')||m.models?.length!==5)throw Error('Living manifest');
 let bytes=0;const seen=new Set();
 for(const e of m.models){
  if(!names.includes(e.kind)||seen.has(e.kind)||e.file!==e.kind+'.glb'||!Number.isInteger(e.bytes)||e.bytes<=0||e.bytes>1048576||!Number.isInteger(e.triangles)||e.triangles<=0||e.triangles>=12000||e.rigged!==names.slice(0,3).includes(e.kind))throw Error('Living asset invalid');
  bytes+=e.bytes;seen.add(e.kind);
 }
 if(bytes>4*1048576)throw Error('Living budget');
 return m.models;
}
async function request(url,limit){const ctl=new AbortController(),timer=setTimeout(()=>ctl.abort(),12000);try{const r=await fetch(url,{signal:ctl.signal});if(!r.ok)throw Error('HTTP '+r.status);const b=await r.arrayBuffer();if(b.byteLength>limit)throw Error('Budget');return b;}finally{clearTimeout(timer);}}
export async function loadLivingArt(T){
 const models=new Map();let skeletonClone=null;
 const joints=['body','head','arm_L','arm_R','forearm_L','forearm_R','leg_L','leg_R','shin_L','shin_R'];
 const kit={count:0,expected:5,rigged:0,person(kind){const source=models.get(kind);if(!source||!skeletonClone)return null;
  const g=skeletonClone(source),bones={};g.traverse(o=>{if(o.isBone)bones[o.name]=o;});
  if(!joints.every(n=>bones[n]))return null;const rest={};for(const name of joints)rest[name]=bones[name].quaternion.clone();return {g,bones,rest};
 },tree(kind){return models.get(kind)||null;}};
 try{
  const base=new URL('./assets/living/',import.meta.url);
  const bytes=await request(new URL('manifest.json',base),32768);
  const list=validateLiving(JSON.parse(new TextDecoder().decode(bytes)));
  const [{GLTFLoader},utils]=await Promise.all([import('https://cdn.jsdelivr.net/npm/three@0.160.1/examples/jsm/loaders/GLTFLoader.js'),import('https://cdn.jsdelivr.net/npm/three@0.160.1/examples/jsm/utils/SkeletonUtils.js')]);
  skeletonClone=utils.clone;
  const loader=new GLTFLoader();
  for(const entry of list)try{
   const data=await request(new URL(entry.file,base),entry.bytes);
   if(data.byteLength!==entry.bytes)throw Error('Size mismatch');
   const {scene}=await loader.parseAsync(data,base.href);
   scene.updateMatrixWorld(true);
   const bounds=new T.Box3().setFromObject(scene),size=bounds.getSize(new T.Vector3()),bones=new Set();let skin=false;
   scene.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true;}if(o.isSkinnedMesh)skin=true;if(o.isBone)bones.add(o.name);});
   if(entry.rigged&&(!skin||!joints.every(n=>bones.has(n))||size.y<1.60||size.y>1.90||bounds.min.y<-.05))throw Error('Human rig or scale');
   if(!entry.rigged&&(size.y<8||size.y>15||bounds.min.y<-.1))throw Error('Tree scale');
   models.set(entry.kind,scene);kit.count++;if(entry.rigged)kit.rigged++;
  }catch(e){console.warn('Living fallback',entry.file,e);}
 }catch(e){console.warn('Living art unavailable',e);}
 return kit;
}
