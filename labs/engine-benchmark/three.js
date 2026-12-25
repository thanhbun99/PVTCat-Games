import * as T from 'three/webgpu';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
export async function start({canvas,width,height,api,buffer,pose,frame,fail,onBackend}){
 const renderer=new T.WebGPURenderer({canvas,antialias:false,alpha:false,forceWebGL:api==='webgl',powerPreference:'high-performance'});renderer.setPixelRatio(1);renderer.setSize(width,height,false);renderer.toneMapping=T.ACESFilmicToneMapping;renderer.outputColorSpace=T.SRGBColorSpace;await renderer.init();onBackend(renderer.backend.isWebGPUBackend?'WebGPU':'WebGL2');
 const scene=new T.Scene();scene.background=new T.Color().setRGB(.46,.65,.75,T.SRGBColorSpace);const camera=new T.PerspectiveCamera(48,width/height,.1,300);
 const light=new T.DirectionalLight(new T.Color().setRGB(1,.93,.8,T.SRGBColorSpace),2);light.position.set(-30,60,35);scene.add(light);scene.add(new T.AmbientLight(new T.Color().setRGB(.35,.39,.42,T.SRGBColorSpace),1));
 const gltf=await new GLTFLoader().parseAsync(buffer,'');scene.add(gltf.scene);const ship=gltf.scene.getObjectByName('Ship'),enemy=gltf.scene.getObjectByName('Corsair');if(!ship||!enemy)throw Error('GLB nodes not found');
 if(renderer.backend.device)renderer.backend.device.lost.then(info=>{if(info.reason!=='destroyed')fail(info.message);});
 await renderer.setAnimationLoop(()=>{try{const p=pose(performance.now());camera.position.set(...p.camera);camera.lookAt(...p.target);ship.position.set(...p.ship);ship.rotation.set(p.pitch,Math.PI/6,p.roll);enemy.position.set(...p.enemy);enemy.rotation.y=-40*Math.PI/180;renderer.render(scene,camera);frame(performance.now());}catch(e){renderer.setAnimationLoop(null);fail(e);}});return renderer;
}
