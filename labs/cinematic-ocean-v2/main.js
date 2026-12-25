import * as T from 'three/webgpu';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { SkyMesh } from 'three/addons/objects/SkyMesh.js';
import { createShip,animateShip,usePhotoWood } from './ship.js?v=0.8.0';
import { createCoast } from './environment.js?v=0.8.0';
import { createOcean } from './ocean.js?v=0.8.0';
import { loadPhotoAssets } from './photo-assets.js?v=0.8.0';

const $=id=>document.getElementById(id);
const PRESETS={
  golden:{elevation:10,azimuth:-55,exposure:.34,sun:0xffd5a1,water:0x155360,cloud:.42,density:.48,light:2.1,fill:.75,env:.22,fog:0x9ca49a},
  day:{elevation:43,azimuth:-60,exposure:.31,sun:0xfff0d7,water:0x176f82,cloud:.35,density:.42,light:2.0,fill:.82,env:.16,fog:0x9fbfc5},
  cloudy:{elevation:23,azimuth:-65,exposure:.30,sun:0xd9e4e6,water:0x294e58,cloud:.76,density:.72,light:.85,fill:1.1,env:.20,fog:0x91a7ad}
};
export async function start(){
  const query=new URLSearchParams(location.search),forceWebGL=query.get('api')==='webgl';
  $('api').value=forceWebGL?'webgl':'auto';
  $('assets').value=query.get('assets')==='procedural'?'procedural':'photo';
  $('assets').onchange=e=>{const u=new URL(location.href);u.searchParams.set('assets',e.target.value);location.href=u.href;};
  $('api').onchange=e=>{const u=new URL(location.href);u.searchParams.set('api',e.target.value);location.href=u.href;};
  $('status').textContent='Đang kiểm tra GPU và trình duyệt…';
  const renderer=new T.WebGPURenderer({antialias:true,forceWebGL,powerPreference:'high-performance'});
  renderer.setPixelRatio(Math.min(devicePixelRatio||1,1.25));renderer.setSize(innerWidth,innerHeight);
  renderer.toneMapping=T.ACESFilmicToneMapping;renderer.outputColorSpace=T.SRGBColorSpace;
  await renderer.init();
  const actualGPU=renderer.backend.isWebGPUBackend===true;
  $('backend').textContent=actualGPU?'WebGPU':'WebGL2';
  $('status').textContent=actualGPU?'Đã khởi tạo WebGPU. Đang dựng cảnh…':'Đang dùng chế độ tương thích WebGL2. Đang dựng cảnh…';
  $('scene').appendChild(renderer.domElement);
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(49,innerWidth/innerHeight,.1,2200);
  const control=new OrbitControls(camera,renderer.domElement);control.enableDamping=true;control.dampingFactor=.075;control.enablePan=false;control.minDistance=9;control.maxDistance=85;control.maxPolarAngle=Math.PI*.475;control.autoRotateSpeed=.35;
  function reset(){camera.position.set(11,6.8,16);control.target.set(0,2.8,-1.7);control.update();}
  reset();
  const sky=new SkyMesh();sky.scale.setScalar(1900);scene.add(sky);
  sky.rayleigh.value=2;sky.mieCoefficient.value=.009;sky.mieDirectionalG.value=.8;sky.cloudElevation.value=.45;
  const sunDir=new T.Vector3(),ocean=createOcean(scene),water=ocean.water;
  const hemi=new T.HemisphereLight(0xdce9f7,0x59604b,2.0),sun=new T.DirectionalLight(0xffe6bc,3);
  sun.castShadow=true;sun.shadow.mapSize.set(1024,1024);Object.assign(sun.shadow.camera,{left:-25,right:25,top:25,bottom:-25,near:1,far:170});sun.shadow.normalBias=.035;sun.shadow.bias=-.0002;
  scene.add(hemi,sun,sun.target);
  const coast=createCoast(scene),ship=createShip();ship.scale.setScalar(1.65);ship.rotation.y=.56;scene.add(ship);
  // A second distant sail is decorative only.
  const second=createShip({enemy:true});second.position.set(-22,0,-23);second.rotation.y=-.7;second.scale.setScalar(1.25);scene.add(second);
  const pmrem=new T.PMREMGenerator(renderer),envScene=new T.Scene();let envTarget=null;
  function weather(key){
    const p=PRESETS[key]||PRESETS.golden;
    sunDir.setFromSphericalCoords(1,T.MathUtils.degToRad(90-p.elevation),T.MathUtils.degToRad(p.azimuth));
    sky.sunPosition.value.copy(sunDir);sky.cloudCoverage.value=p.cloud;sky.cloudDensity.value=p.density;
    water.sunDirection.value.copy(sunDir);water.sunColor.value.set(p.sun);water.waterColor.value.set(p.water);
    renderer.toneMappingExposure=p.exposure;sun.color.set(p.sun);sun.intensity=p.light;sun.position.copy(sunDir).multiplyScalar(75);hemi.intensity=p.fill;
    scene.environmentIntensity=p.env;scene.fog=new T.Fog(p.fog,65,240);ocean.setHaze(p.fog);
    // Bake the physical environment once per preset, not per frame.
    envScene.add(sky);
    try{const next=pmrem.fromScene(envScene,.04,.1,2200,{size:128});const previous=envTarget;envTarget=next;scene.environment=next.texture;previous?.dispose();}
    finally{scene.add(sky);}
  }
  function quality(q){
    const high=q==='high',low=q==='low';
    renderer.setPixelRatio(Math.min(devicePixelRatio||1,high?1.75:low?.85:1.25));
    renderer.setSize(innerWidth,innerHeight);renderer.shadowMap.enabled=!low;
    ocean.setQuality(q);coast.setQuality(q);second.visible=!low;
  }
  let failed=false;
  function fail(error){failed=true;renderer.setAnimationLoop(null);console.error('[Hải Trình WebGPU]',error);$('status').textContent='Bộ dựng hình gặp lỗi. Hãy tải lại hoặc chọn WebGL2.';for(const id of ['bench','weather','quality','orbit','reset','waves'])$(id).disabled=true;}
  if(actualGPU&&renderer.backend.device){
    renderer.backend.device.addEventListener('uncapturederror',e=>fail(e.error));
    renderer.backend.device.lost.then(info=>{if(info.reason!=='destroyed')fail(info.message);});
  }
  renderer.domElement.addEventListener('webglcontextlost',event=>{event.preventDefault();fail('WebGL context lost');});
  quality($('quality').value);weather($('weather').value);ocean.setWaves($('waves').value);
  if($('assets').value==='photo'){
    $('asset-status').textContent='Đang tải 2 bộ vật liệu 1K từ Poly Haven…';
    try{const assets=await loadPhotoAssets();const a=usePhotoWood(assets.wood),b=coast.usePhotoRock(assets.rock);$('asset-status').textContent='Ảnh chụp: '+(a?'gỗ ✓':'gỗ dự phòng')+' · '+(b?'đá ✓':'đá dự phòng');}
    catch(error){console.warn('Photo material fallback',error);$('asset-status').textContent='Không tải được ảnh chụp; dùng vật liệu dự phòng.';}
  }else $('asset-status').textContent='Vật liệu tạo bằng mã · không tải ảnh ngoài.';
  await renderer.compileAsync(scene,camera);
  await renderer.renderAsync(scene,camera);
  if(failed)return;
  $('status').textContent=actualGPU?'WebGPU đang hoạt động · Cảnh thử nghiệm':'WebGL2 đang hoạt động · Chế độ tương thích';
  for(const id of ['quality','weather','bench','orbit','reset','waves'])$(id).disabled=false;
  ship.rotation.order=second.rotation.order='YXZ';
  let last=0,clock=0,frames=0,windowTime=0,bench=null;
  function cancelBench(message){if(!bench)return;bench=null;$('bench').disabled=false;$('bench').textContent='Đo hiệu năng 10 giây';$('result').textContent=message;}
  $('quality').onchange=e=>{cancelBench('Đã đổi chất lượng. Hãy đo lại.');quality(e.target.value);};
  $('weather').onchange=e=>{cancelBench('Đã đổi khung cảnh. Hãy đo lại.');try{weather(e.target.value);}catch(error){fail(error);}};
  $('waves').onchange=e=>{cancelBench('Đã đổi mức sóng. Hãy đo lại.');ocean.setWaves(e.target.value);};
  $('orbit').onclick=()=>{control.autoRotate=!control.autoRotate;$('orbit').textContent='Tự xoay: '+(control.autoRotate?'Bật':'Tắt');$('orbit').setAttribute('aria-pressed',String(control.autoRotate));};
  $('reset').onclick=reset;
  $('bench').onclick=()=>{bench={start:performance.now(),samples:[]};$('bench').disabled=true;$('result').textContent='Đang đo. Giữ trang này ở phía trước.';};
  document.addEventListener('visibilitychange',()=>{last=0;frames=0;windowTime=0;if(document.hidden)cancelBench('Đã dừng đo vì chuyển sang thẻ khác.');});
  addEventListener('resize',()=>{camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight);cancelBench('Kích thước màn hình đã đổi. Hãy đo lại.');});
  await renderer.setAnimationLoop(now=>{
    if(failed||document.hidden){last=0;return;}
    const raw=last?Math.max(0,now-last):0;last=now;const dt=Math.min(.1,raw/1000);clock+=dt;
    ocean.update(clock);
    function floatShip(v,scale){
      const x=v.position.x,z=v.position.z,h=v.rotation.y;
      const dx=Math.sin(h),dz=Math.cos(h),length=2.2*scale,width=.85*scale;
      const front=ocean.height(x+dx*length,z+dz*length,clock),back=ocean.height(x-dx*length,z-dz*length,clock);
      const right=ocean.height(x+dz*width,z-dx*width,clock),left=ocean.height(x-dz*width,z+dx*width,clock);
      v.position.y=.04+(front+back+right+left)*.25;
      v.rotation.x=-Math.atan2(front-back,2*length);
      v.rotation.z=Math.atan2(right-left,2*width);
    }
    floatShip(ship,1.65);floatShip(second,1.25);
    animateShip(ship,clock,2.4,.12,0);animateShip(second,clock+2,1.0,.12,0);
    control.update();
    try{renderer.render(scene,camera);}catch(error){fail(error);return;}
    if(raw>0){windowTime+=raw;frames++;}
    if(windowTime>=700){$('fps').textContent=String(Math.round(frames*1000/windowTime));frames=0;windowTime=0;}
    if(bench){
      const elapsed=now-bench.start;
      if(raw>0&&elapsed>=raw)bench.samples.push(raw);
      $('bench').textContent='Đang đo '+Math.min(10,Math.floor(elapsed/1000))+'/10 giây';
      if(elapsed>=10000){
        const samples=bench.samples.sort((a,b)=>a-b),sum=samples.reduce((a,b)=>a+b,0);
        const avg=samples.length&&sum?samples.length*1000/sum:0,p95=samples[Math.max(0,Math.ceil(samples.length*.95)-1)]||0;
        cancelBench('Kết quả: '+(actualGPU?'WebGPU':'WebGL2')+' · '+$('quality').selectedOptions[0].text+' · Sóng '+$('waves').selectedOptions[0].text+'\nTrung bình: '+avg.toFixed(1)+' FPS · P95: '+p95.toFixed(1)+' ms/khung\n'+samples.length+' khung hình · '+Math.round(innerWidth*renderer.getPixelRatio())+' × '+Math.round(innerHeight*renderer.getPixelRatio())+' px');
      }
    }
  });
}
