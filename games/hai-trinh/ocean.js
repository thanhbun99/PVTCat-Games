import * as T from '../../shared/three.js';
import { ISLANDS, coastlineRadius } from './config.js';

// Colors are authored in sRGB; Three converts Color uniforms to linear light.
const WATER_PALETTES = {
  dawn:   { deep: '#176a7d', shallow: '#4bbaa9', sky: '#e8b99a', sun: '#ffcb8c', light: [-0.65, 0.42, -0.64], swell: 0.075 },
  day:    { deep: '#0c6981', shallow: '#43b7a5', sky: '#b5dae0', sun: '#fff0d5', light: [-0.48, 0.80, -0.35], swell: 0.065 },
  sunset: { deep: '#155d73', shallow: '#48a698', sky: '#dca48a', sun: '#ffd197', light: [-0.65, 0.36, -0.62], swell: 0.075 },
  night:  { deep: '#0d3a54', shallow: '#347d80', sky: '#6483ad', sun: '#b7d7ff', light: [-0.35, 0.72, -0.52], swell: 0.065 },
  storm:  { deep: '#214f60', shallow: '#5d9690', sky: '#869d9e', sun: '#bccbd0', light: [-0.30, 0.80, -0.45], swell: 0.155 }
};

// The islands never move. Bake their radial shoreline distance once rather than
// evaluating eight atan/sin/cos combinations for every water pixel every frame.
// RG stores one 16-bit value in ordinary RGBA8: linear filtering and a linear
// decode preserve interpolation across byte carries without float extensions.
const SHORE_SIZE = 512;
const SHORE_EXTENT = 80;
const SHORE_MIN = -2;
const SHORE_MAX = 8;

function createShoreDistanceTexture() {
  const size=SHORE_SIZE, span=SHORE_EXTENT*2, step=span/size;
  const distances=new Float32Array(size*size);
  distances.fill(SHORE_MAX);

  // Rasterize only each island's influence rectangle; the rest is deep water.
  for(const island of ISLANDS) {
    const outer=1.17*island.r, inner=.83*island.r;
    const reach=outer+SHORE_MAX;
    const firstX=Math.max(0,Math.floor((island.x-reach+SHORE_EXTENT)/step));
    const lastX=Math.min(size-1,Math.ceil((island.x+reach+SHORE_EXTENT)/step));
    const firstZ=Math.max(0,Math.floor((island.z-reach+SHORE_EXTENT)/step));
    const lastZ=Math.min(size-1,Math.ceil((island.z+reach+SHORE_EXTENT)/step));
    for(let iz=firstZ;iz<=lastZ;iz++) {
      const dz=-SHORE_EXTENT+(iz+.5)*step-island.z;
      for(let ix=firstX;ix<=lastX;ix++) {
        const index=iz*size+ix;
        if(distances[index]<=SHORE_MIN) continue;
        const dx=-SHORE_EXTENT+(ix+.5)*step-island.x;
        const distance=Math.hypot(dx,dz);
        if(distance-outer>=distances[index]) continue;
        if(distance-inner<=SHORE_MIN) {distances[index]=SHORE_MIN;continue;}
        const shore=distance-coastlineRadius(island,Math.atan2(dz,dx));
        if(shore<distances[index]) distances[index]=Math.max(SHORE_MIN,shore);
      }
    }
  }

  const bytes=new Uint8Array(size*size*4);
  for(let i=0;i<distances.length;i++) {
    const value=Math.round((distances[i]-SHORE_MIN)/(SHORE_MAX-SHORE_MIN)*65535);
    bytes[i*4]=value>>>8;
    bytes[i*4+1]=value&255;
    bytes[i*4+3]=255;
  }
  const texture=new T.DataTexture(bytes,size,size,T.RGBAFormat,T.UnsignedByteType);
  texture.name='Static shoreline distance';
  texture.minFilter=T.LinearFilter;
  texture.magFilter=T.LinearFilter;
  texture.wrapS=texture.wrapT=T.ClampToEdgeWrapping;
  texture.generateMipmaps=false;
  texture.colorSpace=T.NoColorSpace;
  texture.flipY=false;
  texture.needsUpdate=true;
  return texture;
}

const waveGLSL = /* glsl */`
  float surfaceHeight(vec2 p, float t, float amount) {
    return amount * (sin(dot(p, vec2(.25, .13)) + t * .85) * .62
                  + sin(dot(p, vec2(-.18, .31)) - t * .64) * .38);
  }
`;

const vertexShader = /* glsl */`
  uniform float uTime;
  uniform float uSwell;
  varying vec3 vWorld;
  varying vec3 vWaveNormal;
  ${waveGLSL}
  void main() {
    vec3 world = (modelMatrix * vec4(position, 1.0)).xyz;
    vec2 p = world.xz;
    world.y += surfaceHeight(p, uTime, uSwell);
    float a = cos(dot(p, vec2(.25, .13)) + uTime * .85) * .62;
    float b = cos(dot(p, vec2(-.18, .31)) - uTime * .64) * .38;
    vWaveNormal = normalize(vec3(-uSwell * (.25*a - .18*b), 1.0,
                                -uSwell * (.13*a + .31*b)));
    vWorld = world;
    gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.0);
  }
`;

const fragmentShader = /* glsl */`
  uniform float uTime;
  uniform float uSwell;
  uniform sampler2D uShoreDistance;
  uniform float uShoreScale;
  uniform vec3 uDeep;
  uniform vec3 uShallow;
  uniform vec3 uSky;
  uniform vec3 uSun;
  uniform vec3 uLightDirection;
  varying vec3 vWorld;
  varying vec3 vWaveNormal;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
  }
  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f*f*(3.0 - 2.0*f);
    return mix(mix(hash(i), hash(i+vec2(1.,0.)), f.x),
               mix(hash(i+vec2(0.,1.)), hash(i+vec2(1.,1.)), f.x), f.y);
  }

  void main() {
    vec2 p = vWorld.xz;
    // Borders contain SHORE_MAX, so clamping also handles the far ocean safely.
    vec2 encodedShore=texture2D(uShoreDistance,p*uShoreScale+.5).rg;
    float shore=dot(encodedShore,vec2(65280.0/65535.0,255.0/65535.0))*10.0-2.0;

    float shallow = 1.0-smoothstep(-.2, 6.0, shore);
    float slowNoise = noise(p*.21+vec2(uTime*.035,-uTime*.022));
    vec3 water = mix(uDeep, uShallow, shallow*.82);
    water *= .94 + .12*slowNoise;

    // Small travelling ripples perturb the normal, rather than painting stripes.
    float r1 = dot(p,vec2(1.4,.82)) + uTime*1.35;
    float r2 = dot(p,vec2(-.65,1.9)) - uTime*.95;
    float r3 = dot(p,vec2(.31,-.23)) + uTime*.34;
    vec3 normal = normalize(vWaveNormal + vec3(
      .055*cos(r1)+.035*cos(r2+r3), 0.0,
      .037*cos(r1*.87)+.045*cos(r2)));
    vec3 viewDirection = normalize(cameraPosition-vWorld);
    float fresnel = pow(1.0-max(dot(normal,viewDirection),0.0),3.0);
    water = mix(water,uSky,.06+fresnel*.23);

    vec3 halfway = normalize(normalize(uLightDirection)+viewDirection);
    float specular = pow(max(dot(normal, halfway),0.0),150.0);
    water += uSun*specular*.55;

    // Quiet caustic patches and a broken moving edge near the coast.
    float n = noise(p*1.55+vec2(uTime*.10,-uTime*.16));
    float caustic = 1.0-smoothstep(.018,.075,abs(n-.50));
    water += uShallow * caustic * shallow * .10;
    float edge = .22 + .15*sin(uTime*1.35 + slowNoise*6.28);
    float foam = 1.0-smoothstep(.10,.43,abs(shore-edge));
    foam *= smoothstep(-.30,.02,shore) * (.58+.42*noise(p*2.7));
    float swellFoam = (1.0-smoothstep(.03,.20,abs(shore-1.10-.2*sin(uTime+slowNoise*4.0))))
                     * smoothstep(.57,.84,n) * .25;
    water = mix(water, mix(uSky,vec3(.75,.87,.79),.65), clamp(foam*.79+swellFoam,0.,.9));

    // Match the distant sea to the atmospheric horizon without an extra pass.
    float fog = smoothstep(95.0,190.0,length(vWorld-cameraPosition));
    water = mix(water,uSky,fog*.78);
    gl_FragColor = vec4(water,1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

const wakeVertexShader = /* glsl */`
  uniform float uTime;
  uniform float uSwell;
  varying vec2 vUV;
  ${waveGLSL}
  void main() {
    vUV=uv;
    vec3 world=(modelMatrix*vec4(position,1.0)).xyz;
    world.y = surfaceHeight(world.xz,uTime,uSwell)+.028;
    gl_Position=projectionMatrix*viewMatrix*vec4(world,1.0);
  }
`;

const wakeFragmentShader = /* glsl */`
  uniform float uTime;
  uniform float uStrength;
  uniform vec3 uFoam;
  varying vec2 vUV;
  void main() {
    float age=vUV.y;
    float x=abs(vUV.x-.5);
    float edge=.035+age*.40;
    float vWake=1.0-smoothstep(.012,.065,abs(x-edge));
    float bubble=.45+.55*sin(age*70.0-uTime*8.0+sin(x*31.0));
    float center=(1.0-smoothstep(.01,.14,x))*.32;
    float alpha=(vWake*.58+center)*bubble*(1.0-age)*smoothstep(0.,.08,age)*uStrength;
    gl_FragColor=vec4(uFoam,alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

/** A single ocean surface and a separate, level wake; no render targets. */
export function createOcean(scene) {
  const day = WATER_PALETTES.day;
  const uniforms = {
    uTime: {value:0},
    uSwell: {value:day.swell},
    uShoreDistance: {value:createShoreDistanceTexture()},
    uShoreScale: {value:1/(SHORE_EXTENT*2)},
    uDeep: {value:new T.Color(day.deep)},
    uShallow: {value:new T.Color(day.shallow)},
    uSky: {value:new T.Color(day.sky)},
    uSun: {value:new T.Color(day.sun)},
    uLightDirection: {value:new T.Vector3(...day.light).normalize()}
  };
  function surfaceGeometry(segments) {
    return new T.PlaneGeometry(460,460,segments,segments).rotateX(-Math.PI/2);
  }
  const surface = new T.Mesh(surfaceGeometry(128), new T.ShaderMaterial({
    uniforms, vertexShader, fragmentShader
  }));
  surface.name='Ocean';
  surface.frustumCulled=false;
  scene.add(surface);

  const wakeUniforms={
    uTime:uniforms.uTime,
    uSwell:uniforms.uSwell,
    uStrength:{value:0},
    uFoam:{value:new T.Color('#bfe4d8')}
  };
  const wake=new T.Mesh(
    new T.PlaneGeometry(5.6,11,4,14).rotateX(-Math.PI/2),
    new T.ShaderMaterial({uniforms:wakeUniforms,vertexShader:wakeVertexShader,
      fragmentShader:wakeFragmentShader,transparent:true,depthWrite:false})
  );
  wake.name='Level ship wake';
  wake.renderOrder=2;
  wake.frustumCulled=false;
  wake.visible=false;
  scene.add(wake);
  let quality='medium';

  return {
    update(dt,time,player,speed=0) {
      uniforms.uTime.value=time;
      const target = player && player.visible!==false ? Math.min(1,Math.abs(speed)/7) : 0;
      wakeUniforms.uStrength.value=T.MathUtils.lerp(wakeUniforms.uStrength.value,target,1-Math.exp(-dt*5));
      wake.visible=wakeUniforms.uStrength.value>.008;
      if (player) {
        const heading=player.rotation.y+(speed<0?Math.PI:0);
        wake.rotation.y=heading;
        wake.position.set(player.position.x-Math.sin(heading)*7,0,player.position.z-Math.cos(heading)*7);
      }
    },
    setQuality(level) {
      if (quality===level) return;
      quality=level;
      const previous=surface.geometry;
      surface.geometry=surfaceGeometry(level==='high'?192:level==='low'?64:128);
      previous.dispose();
    },
    setWeather(id) {
      const p=WATER_PALETTES[id]||WATER_PALETTES.day;
      uniforms.uDeep.value.set(p.deep);
      uniforms.uShallow.value.set(p.shallow);
      uniforms.uSky.value.set(p.sky);
      uniforms.uSun.value.set(p.sun);
      uniforms.uLightDirection.value.set(...p.light).normalize();
      uniforms.uSwell.value=p.swell;
      wakeUniforms.uFoam.value.set(id==='night'?'#638f9e':id==='storm'?'#aac8c3':'#bfe4d8');
    }
  };
}
