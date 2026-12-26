// Load only the original Blender kit. The existing renderer remains a safe fallback.
import {DEF} from './simulation.js?v=0.5.1';
const LIMIT=4*1024*1024, TOTAL=20*1024*1024;
const EXPECTED=['house-a.glb','house-b.glb','hall-a.glb','barracks-a.glb','tower-a.glb','wall-a.glb','lumber-a.glb','quarry-a.glb','farm-a.glb'];
export function validateManifest(doc){
 if(doc?.schema!==1||typeof doc.generator!=='string'||!doc.generator.startsWith('Blender ')||!Array.isArray(doc.models)||doc.models.length!==EXPECTED.length)throw Error('Invalid Blender manifest');
 let total=0;const seen=new Set();
 for(const m of doc.models){
  if(!EXPECTED.includes(m.file)||m.file!==m.type+'-'+m.variant+'.glb'||seen.has(m.file)||!DEF[m.type])throw Error('Unexpected art model');
  if(!Number.isInteger(m.bytes)||m.bytes<=0||m.bytes>LIMIT||!Number.isInteger(m.triangles)||m.triangles<=0||m.triangles>40000||!Number.isFinite(m.height)||m.height<=0||m.height>=13)throw Error('Art budget exceeded');
  if(!Array.isArray(m.footprint)||m.footprint[0]!==DEF[m.type].w||m.footprint[1]!==DEF[m.type].d)throw Error('Art footprint mismatch');
  total+=m.bytes;seen.add(m.file);
 }
 if(total>TOTAL)throw Error('Art kit too large');
 return doc.models;
}
async function request(url,ms){const abort=new AbortController(),timer=setTimeout(()=>abort.abort(),ms);try{const r=await fetch(url,{signal:abort.signal,cache:'default'});if(!r.ok)throw Error('Art HTTP '+r.status);return await r.arrayBuffer();}finally{clearTimeout(timer);}}
export async function loadBlenderArt(T){
 const models=new Map(),textures=new Set();let total=0;const kit={count:0,expected:EXPECTED.length,clone(type,v){const list=models.get(type);const instance=list?.length?list[v%list.length].clone(true):null;if(instance)instance.userData.blender=true;return instance;},setAnisotropy(n){for(const t of textures){if(t.anisotropy!==n){t.anisotropy=n;t.needsUpdate=true;}}}};
 try{
  const base=new URL('./assets/blender/',import.meta.url);
  const bytes=await request(new URL('manifest.json',base),4000);
  if(bytes.byteLength>32768)throw Error('Invalid manifest size');
  const list=validateManifest(JSON.parse(new TextDecoder().decode(bytes)));
  const {GLTFLoader}=await import('https://cdn.jsdelivr.net/npm/three@0.160.1/examples/jsm/loaders/GLTFLoader.js');
  const loader=new GLTFLoader();
  // Sequential requests cap simultaneous decoding memory.
  for(const entry of list){
   try{
    const buffer=await request(new URL(entry.file,base),12000);
    if(buffer.byteLength!==entry.bytes||total+buffer.byteLength>TOTAL)throw Error('Art file size mismatch');
    const gltf=await loader.parseAsync(buffer,base.href);
    const model=gltf.scene;model.updateMatrixWorld(true);
    const b=new T.Box3().setFromObject(model),d=DEF[entry.type];
    if(b.isEmpty()||b.min.x < -d.w/2-.08||b.max.x>d.w/2+.08||b.min.z < -d.d/2-.08||b.max.z>d.d/2+.08||b.min.y<-.08||b.max.y>13)throw Error('Art model bounds');
    model.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true;for(const m of (Array.isArray(o.material)?o.material:[o.material]))for(const k of ['map','normalMap','roughnessMap','metalnessMap','aoMap'])if(m?.[k])textures.add(m[k]);}});
    if(!models.has(entry.type))models.set(entry.type,[]);
    models.get(entry.type).push(model);kit.count++;total+=buffer.byteLength;
   }catch(e){console.warn('[Thanh Lang] Blender model fallback',entry.file,e);}
  }
 }catch(e){console.warn('[Thanh Lang] Blender kit unavailable; keeping legacy art.',e);}
 return kit;
}
