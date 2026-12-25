import * as pc from 'playcanvas';
export async function start({canvas,width,height,api,buffer,pose,frame,fail,onBackend}){
 const device=await pc.createGraphicsDevice(canvas,{deviceTypes:api==='webgl'?[pc.DEVICETYPE_WEBGL2]:[pc.DEVICETYPE_WEBGPU],antialias:false,alpha:false,powerPreference:'high-performance'});
 onBackend(device.isWebGPU?'WebGPU':'WebGL2');device.maxPixelRatio=1;
 const opts=new pc.AppOptions();opts.graphicsDevice=device;opts.componentSystems=[pc.RenderComponentSystem,pc.CameraComponentSystem,pc.LightComponentSystem];opts.resourceHandlers=[pc.TextureHandler,pc.ContainerHandler];
 const app=new pc.AppBase(canvas);app.init(opts);app.setCanvasResolution(pc.RESOLUTION_FIXED,width,height);app.scene.ambientLight=new pc.Color(.35,.39,.42);
 const camera=new pc.Entity('Camera');camera.addComponent('camera',{fov:48,nearClip:.1,farClip:300,clearColor:new pc.Color(.46,.65,.75),toneMapping:pc.TONEMAP_ACES,gammaCorrection:pc.GAMMA_SRGB});app.root.addChild(camera);
 const light=new pc.Entity('Sun');light.addComponent('light',{type:'directional',color:new pc.Color(1,.93,.8),intensity:2,castShadows:false});light.setPosition(-30,60,35);light.lookAt(0,0,0);light.rotateLocal(90,0,0);app.root.addChild(light);
 const url=URL.createObjectURL(new Blob([buffer],{type:'model/gltf-binary'}));let asset;try{asset=await new Promise((resolve,reject)=>app.assets.loadFromUrlAndFilename(url,'scene.glb','container',(error,a)=>error?reject(error):resolve(a)));}finally{URL.revokeObjectURL(url);}
 const model=asset.resource.instantiateRenderEntity({castShadows:false,receiveShadows:false});app.root.addChild(model);
 const ship=model.findByName('Ship'),enemy=model.findByName('Corsair');if(!ship||!enemy)throw Error('GLB nodes not found');const degrees=180/Math.PI;
 function update(){const p=pose(performance.now());camera.setPosition(...p.camera);camera.lookAt(...p.target);ship.setPosition(...p.ship);ship.setEulerAngles(p.pitch*degrees,30,p.roll*degrees);enemy.setPosition(...p.enemy);enemy.setEulerAngles(0,-40,0);}
 update();app.on('update',update);app.on('postrender',()=>frame(performance.now()));device.on('devicelost',()=>fail('GPU device lost'));app.start();return app;
}
