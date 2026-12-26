import * as T from '../../shared/three.js';

// Deliberate art presets: nighttime retains enough fill light to navigate.
const PRESETS = {
  dawn: { sky:'#637c9c', horizon:'#e8b99a', sun:'#ffd293', ground:'#576e6b', light:[-.65,.42,-.64], direct:1.75, fill:1.45, exposure:1.05, fog:[90,210], cloud:'#e9cbb6', roughness:.25 },
  day: { sky:'#78a8c4', horizon:'#b5dce1', sun:'#fff0d5', ground:'#385e55', light:[-.48,.80,-.35], direct:2.45, fill:1.55, exposure:1.07, fog:[86,205], cloud:'#e7ece6', roughness:0 },
  sunset: { sky:'#596b8c', horizon:'#dca48a', sun:'#ffd197', ground:'#525c65', light:[-.65,.36,-.62], direct:1.9, fill:1.35, exposure:1.05, fog:[85,200], cloud:'#dcc1ad', roughness:.25 },
  night: { sky:'#101b33', horizon:'#6483ad', sun:'#c5ddff', ground:'#3e5265', light:[-.35,.72,-.52], direct:1.05, fill:1.28, exposure:1.07, fog:[85,185], cloud:'#46566d', roughness:.15 },
  storm: { sky:'#394d61', horizon:'#869d9e', sun:'#d0dce2', ground:'#677973', light:[-.30,.80,-.45], direct:1.08, fill:1.90, exposure:1.04, fog:[42,132], cloud:'#687d89', roughness:1 }
};

function seededRandom() {
  let value=94721;
  return ()=>{value=(value*1664525+1013904223)>>>0;return value/4294967296;};
}

const skyVertex = /* glsl */`
  varying vec3 vDirection;
  void main(){
    vDirection=normalize(position);
    gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);
  }
`;
const skyFragment = /* glsl */`
  uniform vec3 uTop;
  uniform vec3 uHorizon;
  uniform vec3 uSun;
  uniform vec3 uDirection;
  uniform float uSunStrength;
  varying vec3 vDirection;
  void main(){
    vec3 dir=normalize(vDirection);
    float vertical=pow(clamp(dir.y,0.,1.),.55);
    vec3 color=mix(uHorizon,uTop,vertical);
    float alignment=max(dot(dir,normalize(uDirection)),0.0);
    color+=uSun*(pow(alignment,24.0)*.035+pow(alignment,900.0)*.48)*uSunStrength;
    gl_FragColor=vec4(color,1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

// A periodic texture baked once, no external assets, no render targets.
function cloudTexture(){
  const n=128,grid=16,random=seededRandom(),a=Float32Array.from({length:grid*grid},random),data=new Uint8Array(n*n*4);
  const at=(x,y)=>a[(y%grid)*grid+x%grid];
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    const xx=x*grid/n,yy=y*grid/n,ix=Math.floor(xx),iy=Math.floor(yy),fx=xx-ix,fy=yy-iy,u=fx*fx*(3-2*fx),v=fy*fy*(3-2*fy);
    const c=(at(ix,iy)*(1-u)+at(ix+1,iy)*u)*(1-v)+(at(ix,iy+1)*(1-u)+at(ix+1,iy+1)*u)*v;
    const k=(y*n+x)*4;data[k]=data[k+1]=data[k+2]=Math.round(c*255);data[k+3]=255;
  }
  const t=new T.DataTexture(data,n,n,T.RGBAFormat,T.UnsignedByteType);t.wrapS=t.wrapT=T.RepeatWrapping;t.magFilter=T.LinearFilter;t.minFilter=T.LinearMipmapLinearFilter;t.generateMipmaps=true;t.colorSpace=T.NoColorSpace;t.needsUpdate=true;return t;
}
const atmosphericFragment=/* glsl */`
  uniform vec3 uTop,uHorizon,uSun,uDirection,uCloud;
  uniform float uSunStrength,uClock,uCoverage,uStorm,uNight,uFlash;
  uniform sampler2D uCloudMap;
  varying vec3 vDirection;
  void main(){
    vec3 dir=normalize(vDirection);
    float height=max(dir.y,0.);
    vec3 color=mix(uHorizon,uTop,pow(height,.58));
    float a=max(dot(dir,normalize(uDirection)),0.);
    float halo=pow(a,15.)*.055+pow(a,85.)*.085;
    float disk=smoothstep(.9988,.9997,a);
    color+=uSun*(halo+disk*.75)*uSunStrength;
    if(height>.015){
      vec2 p=dir.xz/max(height+.22,.22)*.16+vec2(uClock*.00065,-uClock*.0003);
      float n=texture2D(uCloudMap,p).r*.52+texture2D(uCloudMap,p*2.13+vec2(.31,.17)).r*.29+texture2D(uCloudMap,p*4.11+vec2(.23,.71)).r*.14+texture2D(uCloudMap,p*8.07).r*.05;
      float cloudAlpha=smoothstep(uCoverage-.085,uCoverage+.11,n)*smoothstep(.015,.16,height);
      float thick=smoothstep(uCoverage-.01,uCoverage+.22,n);
      vec3 cloud=mix(uCloud*.56,uCloud*(.85+.22*pow(a,6.)),thick);
      cloud+=uSun*pow(a,10.)*.085*(1.-uStorm)*(1.-uNight);
      color=mix(color,cloud,cloudAlpha*(.78+.18*uStorm));
    }
    color+=vec3(.11,.15,.21)*uFlash;
    gl_FragColor=vec4(color,1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

// Interpolation state is numerical and bounded; no geometry or shader rebuild
// when weather changes.
const cloudCover={dawn:.48,day:.56,sunset:.49,night:.61,storm:.36};
const lerp=(a,b,t)=>a+(b-a)*t;
export function climateStep(value,target,dt){
  return lerp(value,target,1-Math.exp(-Math.max(0,dt)*1.8));
}
/** One sky mesh, one rain batch and optional distant lightning. */
export function createWeather(scene,{sun,hemisphere,renderer,reduceMotion=false,onThunder=()=>{}}) {
  let preset='day';
  let quality='medium';
  let elapsed=0,stormAmount=0,nightAmount=0,rough=0,first=true;
  let cloudMap=null;
  const random=seededRandom();
  const uniforms={
    uTop:{value:new T.Color()},uHorizon:{value:new T.Color()},
    uSun:{value:new T.Color()},uDirection:{value:new T.Vector3()},
    uSunStrength:{value:1},uCloud:{value:new T.Color()},uClock:{value:0},uCoverage:{value:.56},uStorm:{value:0},uNight:{value:0},uFlash:{value:0},uCloudMap:{value:null}
  };
  const sky = new T.Mesh(new T.SphereGeometry(180,32,16),new T.ShaderMaterial({
    uniforms,vertexShader:skyVertex,fragmentShader:skyFragment,
    side:T.BackSide,depthWrite:false
  }));
  sky.name='Atmospheric sky';
  sky.frustumCulled=false;
  sky.renderOrder=-10;
  scene.add(sky);

  const starPositions=[];
  for(let i=0;i<180;i++) {
    const a=random()*Math.PI*2;
    const y=.18+random()*.80;
    const rr=Math.sqrt(1-y*y);
    starPositions.push(Math.cos(a)*rr*165,y*165,Math.sin(a)*rr*165);
  }
  const starGeometry=new T.BufferGeometry();
  starGeometry.setAttribute('position',new T.Float32BufferAttribute(starPositions,3));
  const stars=new T.Points(starGeometry,new T.PointsMaterial({
    color:'#d9e9ff',size:.42,sizeAttenuation:true,transparent:true,opacity:.8,depthWrite:false,fog:false
  }));
  stars.name='Night sky stars';
  stars.frustumCulled=false;
  scene.add(stars);

  const maxRain=1000;
  const rainColors=new Float32Array(maxRain*6);
  const drops=new Float32Array(maxRain*3);
  const rainPositions=new Float32Array(maxRain*6);
  for(let i=0;i<maxRain;i++) {
    drops[i*3]=(random()-.5)*68;
    drops[i*3+1]=random()*38;
    drops[i*3+2]=(random()-.5)*68;
    const brightness=.42+(i%5)*.10;
    rainColors.set([brightness,brightness,brightness,brightness*.36,brightness*.36,brightness*.36],i*6);
  }
  const rainGeometry=new T.BufferGeometry();
  rainGeometry.setAttribute('position',new T.BufferAttribute(rainPositions,3).setUsage(T.DynamicDrawUsage));
  rainGeometry.setAttribute('color',new T.BufferAttribute(rainColors,3));
  const rain=new T.LineSegments(rainGeometry,new T.LineBasicMaterial({
    color:'#c3dce4',vertexColors:true,transparent:true,opacity:.32,depthWrite:false
  }));
  rain.name='Storm rain';
  rain.frustumCulled=false;
  rain.renderOrder=5;
  scene.add(rain);

  // One distant flash every ~15 seconds; never a rapidly repeating strobe.
  let flashAge=100;
  let nextFlash=14;
  let rainCount=400,thunderAt=Infinity;
  const targets={};
  for(const [id,p] of Object.entries(PRESETS))targets[id]={...p,top:new T.Color(p.sky),horizonColor:new T.Color(p.horizon),sunColor:new T.Color(p.sun),groundColor:new T.Color(p.ground),fillColor:new T.Color(id==='night'?'#a1bbdf':p.horizon),cloudColor:new T.Color(p.cloud),direction:new T.Vector3(...p.light).normalize()};
  let baseDirect=PRESETS.day.direct;
  rainGeometry.setDrawRange(0,rainCount*2);

  function advanceClimate(dt,immediate=false){
    const p=targets[preset],k=immediate?1:1-Math.exp(-Math.max(dt,0)*1.8);
    const blend=(v,target)=>lerp(v,target,k);
    uniforms.uTop.value.lerp(p.top,k);uniforms.uHorizon.value.lerp(p.horizonColor,k);
    uniforms.uSun.value.lerp(p.sunColor,k);uniforms.uDirection.value.lerp(p.direction,k).normalize();
    uniforms.uSunStrength.value=blend(uniforms.uSunStrength.value,preset==='storm'?.07:preset==='night'?.52:1);
    uniforms.uCloud.value.lerp(p.cloudColor,k);uniforms.uCoverage.value=blend(uniforms.uCoverage.value,cloudCover[preset]);
    stormAmount=blend(stormAmount,preset==='storm'?1:0);nightAmount=blend(nightAmount,preset==='night'?1:0);rough=blend(rough,p.roughness);
    uniforms.uStorm.value=stormAmount;uniforms.uNight.value=nightAmount;
    if(!scene.background?.isColor)scene.background=new T.Color();
    scene.background.copy(uniforms.uHorizon.value);
    if(!scene.fog?.isFog)scene.fog=new T.Fog(p.horizon,...p.fog);
    scene.fog.color.copy(uniforms.uHorizon.value);scene.fog.near=blend(scene.fog.near,p.fog[0]);scene.fog.far=blend(scene.fog.far,p.fog[1]);
    sun.color.copy(uniforms.uSun.value);baseDirect=blend(baseDirect,p.direct);
    hemisphere.color.lerp(p.fillColor,k);hemisphere.groundColor.lerp(p.groundColor,k);hemisphere.intensity=blend(hemisphere.intensity,p.fill);
    renderer.toneMappingExposure=blend(renderer.toneMappingExposure,p.exposure);
    rain.visible=stormAmount>.015;rain.material.opacity=.53*stormAmount;
    stars.visible=nightAmount>.015;
  }
  function setPreset(id,immediate=false) {
    const next=Object.hasOwn(PRESETS,id)?id:'day';
    if(next!==preset){flashAge=100;nextFlash=elapsed+12;thunderAt=Infinity;}
    preset=next;
    advanceClimate(0,immediate||first);first=false;
    sun.intensity=baseDirect;
  }

  setPreset('day',true);
  return {
    get preset(){return preset;},
    get roughness(){return rough;},
    get nightLight(){return nightAmount*.95+stormAmount*.20;},
    get stormAmount(){return stormAmount;},
    get lightDirection(){return uniforms.uDirection.value;},
    setPreset,
    setQuality(level) {
      quality=level;
      const rich=level!=='low';
      if(rich&&!cloudMap){cloudMap=cloudTexture();uniforms.uCloudMap.value=cloudMap;}
      const fragment=rich?atmosphericFragment:skyFragment;
      if(sky.material.fragmentShader!==fragment){sky.material.fragmentShader=fragment;sky.material.needsUpdate=true;}
      rainCount=quality==='ultra'?1000:quality==='high'?800:quality==='low'?150:400;
      rainGeometry.setDrawRange(0,rainCount*2);
    },
    update(dt,time,playerPosition) {
      elapsed+=dt;advanceClimate(dt);
      uniforms.uClock.value=time;
      if(playerPosition) {
        sky.position.set(playerPosition.x,0,playerPosition.z);
        stars.position.copy(sky.position);
        rain.position.set(playerPosition.x,0,playerPosition.z);
      }
      if(stars.visible)stars.material.opacity=nightAmount*(.76+.06*Math.sin(time*.4));
      if(rain.visible) {
        for(let i=0;i<rainCount;i++) {
          const d=i*3, v=i*6;
          const speed=19+(i%5)*2.1,wind=3.0+2.2*stormAmount;
          drops[d]+=dt*wind;
          drops[d+1]-=dt*speed;
          drops[d+2]-=dt*.8;
          if(drops[d+1]<.3) drops[d+1]+=38;
          if(drops[d]>34) drops[d]-=68;
          if(drops[d+2]<-34) drops[d+2]+=68;
          rainPositions[v]=drops[d];rainPositions[v+1]=drops[d+1];rainPositions[v+2]=drops[d+2];
          rainPositions[v+3]=drops[d]-wind*.048;rainPositions[v+4]=drops[d+1]+speed*.048;rainPositions[v+5]=drops[d+2]+.038;
        }
        rainGeometry.attributes.position.needsUpdate=true;
      }
      // A single gentle distant flash, not a strobe; thunder is delayed.
      if(preset==='storm'&&stormAmount>.8&&elapsed>=nextFlash){
        flashAge=0;nextFlash=elapsed+16+random()*9;thunderAt=elapsed+1.5+random()*1.7;
      }
      if(elapsed>=thunderAt){thunderAt=Infinity;onThunder();}
      flashAge+=dt;
      const flash=reduceMotion?0:Math.max(0,1-flashAge/.65)*stormAmount;
      uniforms.uFlash.value=flash*.55;
      sun.intensity=baseDirect+flash*.65;
    }
  };
}
