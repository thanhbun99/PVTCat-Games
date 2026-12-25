import * as T from '../../shared/three.js';

// Deliberate art presets: nighttime retains enough fill light to navigate.
const PRESETS = {
  dawn: { sky:'#697f9c', horizon:'#e8b99a', sun:'#ffd293', ground:'#576e6b', light:[-.65,.42,-.64], direct:1.75, fill:1.45, exposure:1.05, fog:[90,210], cloud:'#e9cbb6', roughness:.25 },
  day: { sky:'#78a8c4', horizon:'#b5dce1', sun:'#fff0d5', ground:'#385e55', light:[-.48,.80,-.35], direct:2.45, fill:1.55, exposure:1.07, fog:[86,205], cloud:'#e7ece6', roughness:0 },
  sunset: { sky:'#697e99', horizon:'#dca48a', sun:'#ffd197', ground:'#525c65', light:[-.65,.36,-.62], direct:1.9, fill:1.35, exposure:1.05, fog:[85,200], cloud:'#dcc1ad', roughness:.25 },
  night: { sky:'#101d38', horizon:'#6483ad', sun:'#b7d7ff', ground:'#263d58', light:[-.35,.72,-.52], direct:.90, fill:1.1, exposure:1.10, fog:[85,185], cloud:'#52657c', roughness:.15 },
  storm: { sky:'#3d5364', horizon:'#869d9e', sun:'#bccbd0', ground:'#3c535c', light:[-.30,.80,-.45], direct:.7, fill:1.55, exposure:1.04, fog:[48,115], cloud:'#7a8a91', roughness:1 }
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
  uniform float uUltra;
  uniform float uTime;
  uniform float uCloudCover;
  uniform vec3 uCloudColor;
  uniform sampler2D uCloudNoise;
  varying vec3 vDirection;
  void main(){
    vec3 dir=normalize(vDirection);
    float vertical=pow(clamp(dir.y,0.,1.),.55);
    vec3 color=mix(uHorizon,uTop,vertical);
    float alignment=max(dot(dir,normalize(uDirection)),0.0);
    color+=uSun*(pow(alignment,24.0)*.035+pow(alignment,900.0)*.48)*uSunStrength;
    #ifdef PVTCAT_ULTRA
    if(dir.y>.025){
      vec2 q=dir.xz/max(dir.y+.24,.25)*.24+vec2(uTime*.0012,-uTime*.0006);
      float n=texture2D(uCloudNoise,q).r*.54+texture2D(uCloudNoise,q*2.05+vec2(.14,.37)).r*.27+texture2D(uCloudNoise,q*4.13+vec2(.45,.17)).r*.13+texture2D(uCloudNoise,q*8.27).r*.06;
      float cover=smoothstep(uCloudCover-.08,uCloudCover+.12,n)*smoothstep(.025,.20,dir.y);
      float body=smoothstep(uCloudCover-.03,uCloudCover+.23,n);
      vec3 cloud=mix(uCloudColor*.58,uCloudColor*(.94+.10*pow(alignment,8.)),body);
      color=mix(color,cloud,cover*.88);
    }
    #endif
    gl_FragColor=vec4(color,1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

/** Low-cost environment: one sky mesh, one cloud batch, stars and pooled rain. */
export function createWeather(scene,{sun,hemisphere,renderer}) {
  let preset='day';
  let quality='medium';
  let elapsed=0;
  const random=seededRandom();
  const uniforms={
    uTop:{value:new T.Color()},uHorizon:{value:new T.Color()},
    uSun:{value:new T.Color()},uDirection:{value:new T.Vector3()},
    uSunStrength:{value:1},uUltra:{value:0},uTime:{value:0},uCloudCover:{value:.51},uCloudColor:{value:new T.Color('#e7ece6')},uCloudNoise:{value:null}
  };
  const sky = new T.Mesh(new T.SphereGeometry(180,32,16),new T.ShaderMaterial({
    uniforms,vertexShader:skyVertex,fragmentShader:skyFragment,
    side:T.BackSide,depthWrite:false
  }));
  sky.name='Atmospheric sky';
  sky.frustumCulled=false;
  sky.renderOrder=-10;
  scene.add(sky);

  // All cloud puffs share one draw call. They stay mostly outside the play area.
  const cloudMaterial=new T.MeshStandardMaterial({color:'#e7ece6',roughness:1,flatShading:true});
  const cloudCount=36;
  const clouds=new T.InstancedMesh(new T.IcosahedronGeometry(1,1),cloudMaterial,cloudCount);
  clouds.name='Distant cloud bank';
  clouds.frustumCulled=false;
  const cloudTransforms=[];
  const transform=new T.Object3D();
  for(let i=0;i<cloudCount;i++) {
    const group=Math.floor(i/3);
    const angle=group/12*Math.PI*2;
    const radius=83+random()*30;
    cloudTransforms.push({
      x:Math.cos(angle)*radius+(i%3-1)*3.1,
      y:24+random()*8,
      z:Math.sin(angle)*radius,
      sx:5+random()*4,sy:1.4+random()*1.7,sz:2.1+random()*2
    });
  }
  scene.add(clouds);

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
  const drops=new Float32Array(maxRain*3);
  const rainPositions=new Float32Array(maxRain*6);
  for(let i=0;i<maxRain;i++) {
    drops[i*3]=(random()-.5)*68;
    drops[i*3+1]=random()*38;
    drops[i*3+2]=(random()-.5)*68;
  }
  const rainGeometry=new T.BufferGeometry();
  rainGeometry.setAttribute('position',new T.BufferAttribute(rainPositions,3).setUsage(T.DynamicDrawUsage));
  const rain=new T.LineSegments(rainGeometry,new T.LineBasicMaterial({
    color:'#bad9dd',transparent:true,opacity:.32,depthWrite:false
  }));
  rain.name='Storm rain';
  rain.frustumCulled=false;
  rain.renderOrder=5;
  scene.add(rain);

  // One distant flash every ~15 seconds; never a rapidly repeating strobe.
  let flashAge=100;
  let nextFlash=14;
  let rainCount=400;
  rainGeometry.setDrawRange(0,rainCount*2);

  function makeCloudNoise(){
    const n=128,grid=16,data=new Uint8Array(n*n*4),values=new Float32Array(grid*grid);let seed=7361;
    for(let i=0;i<values.length;i++){seed=(Math.imul(seed,1664525)+1013904223)>>>0;values[i]=seed/4294967296;}
    const get=(x,y)=>values[(y%grid)*grid+x%grid];
    for(let y=0;y<n;y++)for(let x=0;x<n;x++){
      const xx=x*grid/n,yy=y*grid/n,ix=Math.floor(xx),iy=Math.floor(yy),fx=xx-ix,fy=yy-iy,u=fx*fx*(3-2*fx),v=fy*fy*(3-2*fy),p=(y*n+x)*4;
      const a=get(ix,iy)*(1-u)+get(ix+1,iy)*u,b=get(ix,iy+1)*(1-u)+get(ix+1,iy+1)*u;
      data[p]=data[p+1]=data[p+2]=Math.round((a*(1-v)+b*v)*255);data[p+3]=255;
    }
    const t=new T.DataTexture(data,n,n,T.RGBAFormat,T.UnsignedByteType);t.wrapS=t.wrapT=T.RepeatWrapping;t.magFilter=T.LinearFilter;t.minFilter=T.LinearMipmapLinearFilter;t.generateMipmaps=true;t.colorSpace=T.NoColorSpace;t.needsUpdate=true;return t;
  }
  function setPreset(id) {
    preset=Object.hasOwn(PRESETS,id)?id:'day';
    const p=PRESETS[preset];
    uniforms.uTop.value.set(p.sky);
    uniforms.uHorizon.value.set(p.horizon);
    uniforms.uSun.value.set(p.sun);
    uniforms.uDirection.value.set(...p.light).normalize();
    uniforms.uSunStrength.value=preset==='storm'?.05:preset==='night'?.45:1;
    if(scene.background?.isColor) scene.background.set(p.horizon);
    else scene.background=new T.Color(p.horizon);
    if(!scene.fog || !scene.fog.isFog) scene.fog=new T.Fog(p.horizon,...p.fog);
    else {scene.fog.color.set(p.horizon);scene.fog.near=p.fog[0];scene.fog.far=p.fog[1];}
    sun.color.set(p.sun);
    sun.intensity=p.direct;
    sun.position.copy(uniforms.uDirection.value).multiplyScalar(85);
    hemisphere.color.set(preset==='night'?'#a1bbdf':p.horizon);
    hemisphere.groundColor.set(p.ground);
    hemisphere.intensity=p.fill;
    renderer.toneMappingExposure=p.exposure;
    cloudMaterial.color.set(p.cloud);
    uniforms.uCloudColor.value.set(p.cloud);
    uniforms.uCloudCover.value=preset==='storm'?.39:preset==='night'?.61:.51;
    clouds.visible=quality!=='low'&&quality!=='ultra';
    rain.visible=preset==='storm';
    stars.visible=preset==='night';
    flashAge=100;
    nextFlash=elapsed+14;
  }

  setPreset('day');
  return {
    get preset(){return preset;},
    get roughness(){return PRESETS[preset].roughness;},
    setPreset,
    setQuality(level) {
      quality=level;
      if(level==='ultra'&&!uniforms.uCloudNoise.value)uniforms.uCloudNoise.value=makeCloudNoise();
      const ultra=level==='ultra';
      if(ultra!==Object.hasOwn(sky.material.defines,'PVTCAT_ULTRA')){
        sky.material.defines=ultra?{PVTCAT_ULTRA:1}:{};sky.material.needsUpdate=true;
      }
      uniforms.uUltra.value=ultra?1:0;
      clouds.visible=quality!=='low'&&quality!=='ultra';
      rainCount=quality==='ultra'?1000:quality==='high'?800:quality==='low'?150:400;
      rainGeometry.setDrawRange(0,rainCount*2);
    },
    update(dt,time,playerPosition) {
      elapsed+=dt;uniforms.uTime.value=time;
      const p=PRESETS[preset];
      if(playerPosition) {
        sky.position.set(playerPosition.x,0,playerPosition.z);
        stars.position.copy(sky.position);
        rain.position.set(playerPosition.x,0,playerPosition.z);
      }
      if(clouds.visible) {
        for(let i=0;i<cloudCount;i++) {
          const c=cloudTransforms[i];
          transform.position.set(c.x+Math.sin(time*.008)*9,c.y,c.z+Math.sin(time*.009+i)*1.5);
          transform.scale.set(c.sx,c.sy,c.sz);
          transform.rotation.set(0,i*.53,0);
          transform.updateMatrix();
          clouds.setMatrixAt(i,transform.matrix);
        }
        clouds.instanceMatrix.needsUpdate=true;
      }
      if(stars.visible) stars.material.opacity=.76+.06*Math.sin(time*.4);
      if(preset==='storm') {
        for(let i=0;i<rainCount;i++) {
          const d=i*3, v=i*6;
          drops[d]+=dt*3.1;
          drops[d+1]-=dt*24;
          drops[d+2]-=dt*.6;
          if(drops[d+1]<.3) drops[d+1]+=38;
          if(drops[d]>34) drops[d]-=68;
          if(drops[d+2]<-34) drops[d+2]+=68;
          rainPositions[v]=drops[d];rainPositions[v+1]=drops[d+1];rainPositions[v+2]=drops[d+2];
          rainPositions[v+3]=drops[d]-.17;rainPositions[v+4]=drops[d+1]+1.25;rainPositions[v+5]=drops[d+2]+.03;
        }
        rainGeometry.attributes.position.needsUpdate=true;
        if(elapsed>=nextFlash) {flashAge=0;nextFlash=elapsed+14+random()*7;}
        flashAge+=dt;
        const flash=Math.max(0,1-flashAge/.34);
        sun.intensity=p.direct+flash*1.25;
      }
    }
  };
}
