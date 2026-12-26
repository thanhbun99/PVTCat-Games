import * as T from '../../shared/three.js';
import { ISLANDS, ENEMY_SPAWNS, WORLD_LIMIT, coastlineRadius } from './config.js?v=0.6.11';
import { createWakeHistory, WAKE_ROWS, WAKE_COLS } from './wake-trail.js?v=0.6.11';

// Colors are authored in sRGB; Three converts Color uniforms to linear light.
const WATER_PALETTES = {
  dawn:   { deep: '#176a7d', shallow: '#4bbaa9', sky: '#e8b99a', sun: '#ffcb8c', light: [-0.65, 0.42, -0.64], swell: 0.18 },
  day:    { deep: '#104a65', shallow: '#45b9a3', sky: '#b5dce1', sun: '#fff0d5', light: [-0.48, 0.80, -0.35], swell: 0.225 },
  sunset: { deep: '#155d73', shallow: '#48a698', sky: '#dca48a', sun: '#ffd197', light: [-0.65, 0.36, -0.62], swell: 0.195 },
  night:  { deep: '#0d3a54', shallow: '#347d80', sky: '#6483ad', sun: '#b7d7ff', light: [-0.35, 0.72, -0.52], swell: 0.13 },
  storm:  { deep: '#214f60', shallow: '#5d9690', sky: '#869d9e', sun: '#bccbd0', light: [-0.30, 0.80, -0.45], swell: 0.41 }
};

// The islands never move. Bake their radial shoreline distance once rather than
// evaluating eight atan/sin/cos combinations for every water pixel every frame.
// RG stores one 16-bit value in ordinary RGBA8: linear filtering and a linear
// decode preserve interpolation across byte carries without float extensions.
const SHORE_SIZE = 1024;
const SHORE_EXTENT = WORLD_LIMIT+18;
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

// Periodic, mipmapped detail replaces per-pixel hash noise. One small texture
// supplies foam breakup, fine normal variation and seabed structure.
function waterDetailTexture(){
  const size=128,bytes=new Uint8Array(size*size*4);let seed=73193;
  const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
  const layers=[8,16,32,64].map(n=>({n,a:Float32Array.from({length:n*n},random)}));
  function sample(layer,x,y){
    const {n,a}=layer,fx=x*n/size,fy=y*n/size,ix=Math.floor(fx),iy=Math.floor(fy);
    const u=fx-ix,v=fy-iy,uu=u*u*(3-2*u),vv=v*v*(3-2*v);
    const at=(i,j)=>a[(j%n)*n+(i%n)];
    return (at(ix,iy)*(1-uu)+at(ix+1,iy)*uu)*(1-vv)+(at(ix,iy+1)*(1-uu)+at(ix+1,iy+1)*uu)*vv;
  }
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const i=(y*size+x)*4;
    bytes[i]=Math.round(255*(sample(layers[0],x,y)*.53+sample(layers[1],x,y)*.30+sample(layers[2],x,y)*.17));
    bytes[i+1]=Math.round(255*sample(layers[2],x,y));bytes[i+2]=Math.round(255*sample(layers[3],x,y));bytes[i+3]=255;
  }
  const t=new T.DataTexture(bytes,size,size,T.RGBAFormat,T.UnsignedByteType);
  t.wrapS=t.wrapT=T.RepeatWrapping;t.magFilter=T.LinearFilter;t.minFilter=T.LinearMipmapLinearFilter;t.generateMipmaps=true;t.colorSpace=T.NoColorSpace;t.needsUpdate=true;return t;
}

const WAVES=Object.freeze([
  [.25,.13,.85,.46],[-.18,.31,-.64,.29],[.52,-.17,1.34,.16],[-.42,-.57,-1.62,.09]
]);
export function waveHeight(x,z,t,amount){
  let h=0;for(const [kx,kz,w,a] of WAVES)h+=Math.sin(kx*x+kz*z+w*t)*a;
  return h*amount;
}
const scalar=x=>Number.isInteger(x)?x.toFixed(1):String(x);
const waveGLSL=/* glsl */`
  float surfaceHeight(vec2 p,float t,float amount){
    return amount*(${WAVES.map(([x,z,w,a])=>'sin(dot(p,vec2('+scalar(x)+','+scalar(z)+'))+t*('+scalar(w)+'))*'+scalar(a)).join('+')});
  }
  vec2 surfaceSlope(vec2 p,float t,float amount){
    return amount*(${WAVES.map(([x,z,w,a])=>'cos(dot(p,vec2('+scalar(x)+','+scalar(z)+'))+t*('+scalar(w)+'))*'+scalar(a)+'*vec2('+scalar(x)+','+scalar(z)+')').join('+')});
  }
`;
const vertexShader=/* glsl */`
  uniform float uTime;
  uniform float uSwell;
  varying vec3 vWorld;
  varying vec3 vWaveNormal;
  ${waveGLSL}
  void main(){
    vec3 world=(modelMatrix*vec4(position,1.0)).xyz;
    vec2 p=world.xz;
    world.y+=surfaceHeight(p,uTime,uSwell);
    vec2 slope=surfaceSlope(p,uTime,uSwell);
    vWaveNormal=normalize(vec3(-slope.x,1.0,-slope.y));
    vWorld=world;
    gl_Position=projectionMatrix*viewMatrix*vec4(world,1.0);
  }
`;

const fragmentShader = /* glsl */`
  uniform float uTime;
  uniform float uSwell;
  uniform sampler2D uShoreDistance;
  uniform float uShoreScale;
  uniform float uDetail;
  uniform sampler2D uWaterDetail;
  uniform vec3 uDeep;
  uniform vec3 uShallow;
  uniform vec3 uSky;
  uniform vec3 uSun;
  uniform vec3 uLightDirection;
  varying vec3 vWorld;
  varying vec3 vWaveNormal;

  float noise(vec2 p){return texture2D(uWaterDetail,p/16.).r;}

  void main() {
    vec2 p = vWorld.xz;
    // Borders contain SHORE_MAX, so clamping also handles the far ocean safely.
    vec2 encodedShore=texture2D(uShoreDistance,p*uShoreScale+.5).rg;
    float shore=dot(encodedShore,vec2(65280.0/65535.0,255.0/65535.0))*10.0-2.0;

    float shallow=1.-smoothstep(-.25,7.,shore);
    float slowNoise=noise(p*.21+vec2(uTime*.035,-uTime*.022));
    vec3 detail=texture2D(uWaterDetail,p*.095+vec2(uTime*.007,-uTime*.011)).rgb;
    float n=detail.r;
    vec3 water=mix(uDeep,uShallow,pow(shallow,.72)*.94);
    water*=.83+.28*slowNoise;
    float reef=smoothstep(.48,.72,detail.g)*smoothstep(.7,2.4,shore)*(1.-smoothstep(3.,6.5,shore));
    water=mix(water,water*vec3(.48,.73,.68),reef*.46*shallow);
    float r1=dot(p,vec2(1.05,.72))+uTime*1.25;
    float r2=dot(p,vec2(-.84,1.48))-uTime*.92;
    float r3=dot(p,vec2(.31,-.23))+uTime*.34;
    float c1=cos(r1+.65*sin(r3)),c2=cos(r2+.38*sin(r1*.42));
    vec3 ripple=vec3(.085*c1+.048*c2,0.,.047*c1+.082*c2);
    ripple+=vec3(detail.g-.5,0.,detail.b-.5)*.11;
    // Fine waves fade with screen-space sampling distance.
    if(uDetail>.1){
      float a=dot(p,vec2(3.4,1.7))+uTime*2.15;
      float b=dot(p,vec2(-2.2,3.8))-uTime*1.7;
      float fine=1.-smoothstep(.45,1.45,max(fwidth(a),fwidth(b)));
      ripple+=vec3(cos(a+.4*sin(r2)),0.,cos(b+.3*sin(r1)))*.043*fine*uDetail;
    }
    vec3 normal=normalize(vWaveNormal+ripple);
    vec3 viewDirection=normalize(cameraPosition-vWorld);
    float facing=max(dot(normal,viewDirection),0.);
    float fresnel=.025+.975*pow(1.-facing,5.);
    water=mix(water,uSky,.045+fresnel*.58);
    vec3 halfway=normalize(normalize(uLightDirection)+viewDirection);
    float ndh=max(dot(normal,halfway),0.);
    // Restrict broad reflection, sharpen directional highlights.
    float sparkle=pow(ndh,260.)*smoothstep(.30,.73,detail.g);
    water+=uSun*(pow(ndh,44.)*.048+sparkle*.92);
    float crest=smoothstep(.78,.97,.5+.5*sin(r1+.55*sin(r2)+n*3.));
    water+=uSky*crest*smoothstep(.46,.79,detail.b)*.075*uDetail;
    float ridge=pow(.5+.5*sin(r1+.35*sin(r2)+slowNoise*3.),12.);
    water+=uSky*ridge*(.015+.025*uDetail)*(.35+.65*n);
    float caustic=1.-smoothstep(.025,.11,abs(detail.g-.5+sin(r1*.68)*.12));
    water+=vec3(.18,.28,.18)*caustic*shallow*(.24+.30*uDetail);
    float edge=.17+.23*sin(uTime*1.42+slowNoise*6.28)+.12*(detail.g-.5);
    float foam=(1.-smoothstep(.06,.32,abs(shore-edge)))*smoothstep(-.35,.04,shore);
    foam*=.48+.52*smoothstep(.22,.72,detail.b);
    float breaker=1.-smoothstep(.035,.18,abs(shore-1.10-.22*sin(uTime+slowNoise*4.)));
    breaker*=smoothstep(.40,.74,n)*.65;
    float bubbles=1.-smoothstep(.08,.27,abs(shore-1.85-.24*sin(uTime*.74+slowNoise*5.)));
    bubbles*=smoothstep(.56,.82,n)*.23;
    water=mix(water,mix(uSky,vec3(.84,.94,.87),.78),clamp(foam*.99+breaker+bubbles,0.,.93));

    // Match the distant sea to the atmospheric horizon without an extra pass.
    float fog = smoothstep(95.0,190.0,length(vWorld-cameraPosition));
    water = mix(water,uSky,fog*.78);
    gl_FragColor = vec4(water,1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

const refinedFragmentShader=/* glsl */`
  uniform vec2 uFogRange;
  uniform float uTime;
  uniform float uSwell;
  uniform sampler2D uShoreDistance;
  uniform float uShoreScale;
  uniform float uDetail;
  uniform sampler2D uWaterDetail;
  uniform vec3 uDeep;
  uniform vec3 uShallow;
  uniform vec3 uSky;
  uniform vec3 uSun;
  uniform vec3 uLightDirection;
  varying vec3 vWorld;
  varying vec3 vWaveNormal;
  void main(){
    vec2 p=vWorld.xz;
    vec2 encoded=texture2D(uShoreDistance,p*uShoreScale+.5).rg;
    float shore=dot(encoded,vec2(65280.0/65535.0,255.0/65535.0))*10.0-2.0;
    float shallows=1.-smoothstep(.0,7.5,shore);
    float dist=length(cameraPosition-vWorld);
    float nearFade=1.-smoothstep(42.,105.,dist);
    vec2 rotated=vec2(dot(p,vec2(.8,.6)),dot(p,vec2(-.6,.8)));
    vec3 nA=texture2D(uWaterDetail,p*.073+vec2(.009,-.006)*uTime).rgb;
    vec3 nB=texture2D(uWaterDetail,rotated*.137+vec2(-.013,.008)*uTime).rgb;
    vec3 nC=texture2D(uWaterDetail,p*.31+vec2(.017,.011)*uTime).rgb;
    float mottling=nA.r*.62+nB.r*.38;
    vec3 water=mix(uDeep,uShallow,pow(shallows,.78)*.91);
    water*=.91+.18*mottling;
    float seabed=smoothstep(.48,.78,nA.g*.65+nB.r*.35)*smoothstep(.45,1.9,shore)*(1.-smoothstep(3.,7.,shore));
    water=mix(water,water*vec3(.58,.78,.70),seabed*.43);
    // Uneven, crossing wave trains rather than parallel periodic stripes.
    // Use existing noise samples to bend the phase; attenuate high-frequency
    // detail in screen space before it can shimmer in the distance.
    float agitation=smoothstep(.13,.41,uSwell);
    float r1=dot(p,vec2(.91,.53))+uTime*1.12+(nA.r-.5)*4.6;
    float r2=dot(p,vec2(-.69,1.26))-uTime*1.08+(nB.r-.5)*4.1;
    float r3=dot(p,vec2(1.90,-1.12))+uTime*1.76+(nA.g-.5)*2.8;
    float c1=cos(r1+.38*sin(r2*.56)),c2=cos(r2+.31*sin(r1*.65)),c3=cos(r3);
    float fine=1.-smoothstep(.13,.55,max(length(dFdx(p*.31)),length(dFdy(p*.31))));
    float midFade=1.-smoothstep(.65,2.4,fwidth(r3));
    vec3 ripple=vec3(.107*c1-.052*c2,.0,.064*c1+.095*c2);
    ripple+=vec3(.068,0.,-.040)*c3*midFade*(.48+.38*uDetail);
    ripple+=vec3(nB.g-.5,0.,nA.g-.5)*.20;
    ripple+=vec3(nC.g-.5,0.,nC.b-.5)*.16*nearFade*fine*uDetail;
    ripple*=.92+.40*agitation;
    // Large wave relief and small normal variation share the same surface.
    vec3 macroNormal=normalize(vWaveNormal);
    vec3 normal=normalize(vec3(macroNormal.x*1.40,macroNormal.y,macroNormal.z*1.40)+ripple);
    float height01=clamp(vWorld.y/max(uSwell,.001),-1.,1.);
    float lift=smoothstep(-.32,.82,height01);
    float trough=smoothstep(.12,.87,-height01);
    float swellRelief=(.10+.085*agitation)*(1.-shallows*.50);
    water*=1.+swellRelief*lift-swellRelief*1.22*trough;
    // Subtle alternating light on the long waves, not extra white lines.
    float waveLight=(sin(r1)*.52+sin(r2)*.33+sin(r3)*.15*midFade);
    water*=1.+waveLight*(.045+.035*agitation)*(.6+.4*mottling);
    vec3 viewDir=normalize(cameraPosition-vWorld);
    float facing=max(dot(normal,viewDir),0.);
    float fresnel=.025+.975*pow(1.-facing,5.);
    water=mix(water,uSky,.035+fresnel*.49);
    vec3 halfway=normalize(normalize(uLightDirection)+viewDir);
    float ndh=max(dot(normal,halfway),0.);
    float glitter=pow(ndh,148.)*smoothstep(.39,.73,nC.r*.6+nB.g*.4);
    water+=uSun*(pow(ndh,40.)*(.041+.015*agitation)+glitter*.66*nearFade);
    // Sky sheen varies continuously with the local wave slope and viewing
    // angle. No reflection render target and no extra texture reads.
    float sheen=smoothstep(.12,.70,1.-facing)*smoothstep(.05,.70,lift);
    water=mix(water,uSky,sheen*(.045+.045*agitation));
    // Broken light patterns in shallow water; avoid a continuous white network.
    float caustic=(1.-smoothstep(.035,.10,abs(nA.g-nB.g*.83-.085)))*smoothstep(.24,.73,nC.r);
    water+=vec3(.065,.13,.10)*caustic*shallows*nearFade;
    // Outward travelling bands with spatially variable timing, soft edges
    // and independent breakup at two scales.
    // Incoming surf moves towards the beach; spatially varying phase
    // avoids a perfectly regular line around each island.
    float phase=shore*3.8+uTime*1.9+nA.r*4.4+nB.r*1.9;
    float band=pow(.5+.5*cos(phase),8.);
    float breakup=smoothstep(.33,.69,nA.r*.48+nB.g*.34+nC.r*.18);
    float edge=.19+.18*sin(uTime*1.42+nA.r*6.28)+.19*(nB.g-.5);
    float shoreFoam=(1.-smoothstep(.045,.36,abs(shore-edge)))*smoothstep(-.32,.08,shore);
    shoreFoam*=.52+.48*breakup;
    float surf=band*breakup*smoothstep(.28,.65,shore)*(1.-smoothstep(1.4,3.8,shore))*.53;
    // Wind-driven caps are restricted to actual high waves and short
    // broken crest patches. Keep open water between them, especially in
    // calm conditions, so the established ship wake stays distinct.
    float peak=smoothstep(.48,.88,height01);
    float crestPatch=smoothstep(.43,.79,nA.r*.43+nB.g*.37+nC.r*.20);
    float crestShape=smoothstep(.32,.89,sin(r1+.20*sin(r2))*.5+.5);
    float offshore=smoothstep(1.8,5.8,shore);
    float whitecap=peak*crestPatch*crestShape*nearFade*offshore*(.13+.34*agitation);
    float foam=clamp(shoreFoam*.75+surf*.77+whitecap,0.,.78);
    water=mix(water,mix(uSky,vec3(.80,.91,.85),.78),foam);
    float fog=smoothstep(uFogRange.x,uFogRange.y,dist);
    water=mix(water,uSky,fog*.78);
    gl_FragColor=vec4(water,1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

// Hull interaction occupies the existing contact layer. It samples the
// same world-space noise, colour and displacement as the historical wake.
const contactVertexShader=/* glsl */`
  uniform float uTime,uSwell,uLift;
  varying vec2 vLocal,vWaterPos;
  ${waveGLSL}
  void main(){
    vec3 world=(modelMatrix*vec4(position,1.0)).xyz;
    vLocal=position.xz;vWaterPos=world.xz;
    world.y=surfaceHeight(world.xz,uTime,uSwell)+uLift;
    gl_Position=projectionMatrix*viewMatrix*vec4(world,1.0);
  }
`;
// Directional relief is composited below the existing foam. These are
// shaded surface ripples, not additional opaque white foam stripes.
const reliefGLSL=/* glsl */`
  vec2 rippleRelief(float phase,float mask,float variation){
    float slope=sin(phase);
    float crest=pow(max(0.,cos(phase)),3.);
    float light=mask*(.60*max(slope,0.)+.40*crest)*variation;
    float shade=mask*max(-slope,0.)*variation;
    return vec2(light,shade);
  }
  // Pale aeration rides the same crest phase as the shaded ripple.
  // Broad soft lobes and broken texture coverage avoid painted white rails.
  float crestAeration(float phase,float field,float grain){
    float crest=smoothstep(.22,.90,cos(phase));
    float breakup=smoothstep(.20,.72,field*.58+grain*.42);
    return crest*(.30+.70*breakup);
  }
  vec4 overPaleFoam(vec4 base,vec3 foam,float amount){
    float a=clamp(amount,0.,.24);
    float total=base.a+a*(1.-base.a);
    return vec4((base.rgb*base.a*(1.-a)+foam*a)/max(total,.001),total);
  }
  vec4 blendRelief(vec3 base,float alpha,vec2 relief,vec3 water,vec3 sky){
    float r=clamp(relief.x+relief.y,0.,.34);
    vec3 tint=mix(water*.64,mix(water,sky,.48),relief.x/max(relief.x+relief.y,.001));
    float total=alpha+r*(1.-alpha);
    vec3 color=(base*alpha+tint*r*(1.-alpha))/max(total,.001);
    return vec4(color,total);
  }
`;
const contactFragmentShader=/* glsl */`
  uniform float uTime,uPower,uReverse,uShoreScale;
  uniform vec3 uFoam,uDeep,uSky;
  uniform sampler2D uWaterDetail,uShoreDistance;
  varying vec2 vLocal,vWaterPos;
  ${reliefGLSL}
  void main(){
    float x=abs(vLocal.x),z=vLocal.y,travelZ=z*uReverse;
    vec2 p=vWaterPos;
    vec3 n=texture2D(uWaterDetail,p*.29+vec2(.031,-.018)*uTime).rgb;
    vec3 m=texture2D(uWaterDetail,vec2(p.x*.83+p.y*.21,p.y*.83-p.x*.21)+vec2(-.043,.025)*uTime).rgb;
    vec3 broad=texture2D(uWaterDetail,p*.108+vec2(-.008,.013)*uTime).rgb;
    float field=smoothstep(.22,.72,broad.r*.52+n.g*.31+m.r*.17);
    float grains=smoothstep(.32,.73,n.r*.58+m.g*.42);
    float lace=smoothstep(.36,.76,n.g*.42+m.r*.58);
    // Approximate the real hull waterline, with a narrow bow and stern.
    float hullWidth=.79*(1.-.86*smoothstep(.65,2.38,z))*(1.-.70*smoothstep(1.05,2.26,-z));
    float hullLength=(1.-smoothstep(2.07,2.54,abs(z)));
    float delta=x-hullWidth;
    float softShade=(1.-smoothstep(-.14,.30,delta))*hullLength*.14;
    // Gentle wash follows the hull instead of an unrelated ellipse.
    float sideWash=(1.-smoothstep(.04,.31+uPower*.13,abs(delta+(n.g-.5)*.065)))*hullLength;
    float sideFoam=sideWash*(.055+.30*uPower)*(.30+.70*lace);
    // A soft bow wave broadens around the forward waterline at speed.
    float bowShape=length(vec2(x/.94,(travelZ-1.42)/1.08));
    float bow=(1.-smoothstep(.055,.27,abs(bowShape-1.+(n.r-.5)*.085)))*smoothstep(.60,1.60,travelZ);
    float bowFoam=bow*uPower*(.10+.23*field);
    // The aft plume overlaps the newest historical wake samples, then
    // feathers out before the V opens. A common world noise prevents a seam.
    float aft=-travelZ;
    float start=smoothstep(1.15,2.25,aft);
    float end=1.-smoothstep(2.90,4.90,aft);
    float halfWidth=.63+.30*clamp(aft-1.55,0.,2.8);
    float plume=(1.-smoothstep(.30,1.,x/max(halfWidth,.01)))*start*end;
    float churn=plume*pow(clamp(uPower,0.,1.),.65)*(.20+.32*field+.19*grains+.12*lace);
    // Soft connecting foam along the aft quarters: continuous from
    // the hull wash to the young V, without widening the contact mesh.
    float bridgeT=clamp((aft-.85)/3.95,0.,1.);
    float bridgeCenter=.84+.68*bridgeT+.09*sin(bridgeT*3.14159);
    bridgeCenter+=(broad.g-.5)*.11+.045*sin(aft*1.8-uTime*1.4);
    float bridgeWidth=.22+.17*bridgeT;
    float bridgeBand=1.-smoothstep(.055,bridgeWidth,abs(x-bridgeCenter));
    float bridgeEnds=smoothstep(.70,1.42,aft)*(1.-smoothstep(3.65,5.05,aft));
    float bridgeGrain=.40+.60*smoothstep(.22,.74,n.g*.44+broad.r*.34+m.r*.22);
    float bridgeFoam=.34*bridgeBand*bridgeEnds*bridgeGrain*pow(clamp(uPower,0.,1.),.78);
    float foam=clamp(sideFoam+bowFoam+churn+bridgeFoam,0.,.78);
    // Soft boundary and shoreline mask for both contact and foam.
    float boundary=(1.-smoothstep(1.95,2.38,x))*(1.-smoothstep(5.65,6.14,abs(z)));
    vec2 rg=texture2D(uShoreDistance,p*uShoreScale+.5).rg;
    float shore=dot(rg,vec2(65280./65535.,255./65535.))*10.-2.;
    float shoreMask=smoothstep(-.10,.48,shore);
    float alpha=clamp(softShade*(1.-foam)+foam,0.,.80)*boundary*shoreMask;
    vec3 foamColor=mix(uFoam,vec3(.93,.98,.96),.27+.29*uPower+.14*grains);
    vec3 color=mix(vec3(.015,.06,.07),foamColor,foam/max(softShade*(1.-foam)+foam,.001));
    // Wave fronts hug the bow/midship and fan outward downstream.
    // Keep side crests close to the hull, with a modest aft fan.
    float downstream=max(0.,1.10-travelZ);
    float spread=.068*downstream+.011*downstream*downstream;
    float radial=x-hullWidth-spread;
    float waviness=.105*sin(travelZ*1.36-uTime*1.12+broad.r*3.1)+.085*(n.g-.5);
    float phase=(radial+waviness)*9.4-uTime*1.65;
    float outer=.91+.34*smoothstep(1.10,4.50,aft);
    float mask=smoothstep(.015,.16,delta)*(1.-smoothstep(outer*.64,outer,delta));
    mask*=smoothstep(-5.65,-4.05,travelZ)*(1.-smoothstep(2.1,3.2,travelZ));
    float variation=.48+.52*field;
    vec2 relief=rippleRelief(phase,mask*uPower*.36*boundary*shoreMask,variation);
    vec4 shaded=blendRelief(color,alpha,relief,uDeep,uSky);
    // Faint white caps follow the curved side waves, with more aeration
    // near the stern and a soft fade away from the hull.
    float crestFoam=crestAeration(phase,field,grains);
    float sideStrength=pow(clamp(uPower,0.,1.),.85);
    float aftBlend=.72+.28*smoothstep(-.6,2.4,aft);
    float paleAmount=.24*crestFoam*mask*sideStrength*aftBlend*boundary*shoreMask;
    vec3 paleFoam=mix(mix(uDeep,uSky,.36),foamColor,.78);
    gl_FragColor=overPaleFoam(shaded,paleFoam,paleAmount);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

const trailVertexShader=/* glsl */`
  uniform float uTime,uSwell,uLift;
  attribute float aAge,aPower,aCap;
  varying vec2 vUV,vWaterPos;
  varying float vAge,vPower,vCap;
  ${waveGLSL}
  void main(){
    vec3 world=(modelMatrix*vec4(position,1.0)).xyz;
    vUV=uv;vWaterPos=world.xz;vAge=aAge;vPower=aPower;vCap=aCap;
    world.y=surfaceHeight(world.xz,uTime,uSwell)+uLift;
    gl_Position=projectionMatrix*viewMatrix*vec4(world,1.0);
  }
`;
const trailFragmentShader=/* glsl */`
  uniform float uTime,uShoreScale,uDetail;
  uniform vec3 uFoam,uDeep,uSky;
  uniform sampler2D uWaterDetail,uShoreDistance;
  varying vec2 vUV,vWaterPos;
  varying float vAge,vPower,vCap;
  ${reliefGLSL}
  void main(){
    float age=clamp(vAge/4.1,0.,1.),side=abs(vUV.x*2.-1.);
    vec2 p=vWaterPos;
    vec3 n=texture2D(uWaterDetail,p*.29+vec2(.031,-.018)*uTime).rgb;
    vec3 m=texture2D(uWaterDetail,vec2(p.x*.83+p.y*.21,p.y*.83-p.x*.21)+vec2(-.043,.025)*uTime).rgb;
    float noiseMix=n.r*.58+m.g*.42;
    // A broad turbulent wake sheet, not two continuous painted rails.
    // Large irregular foam patches fill the wedge, with fine aeration
    // and interrupted, softer outer shoulders.
    vec3 broad=texture2D(uWaterDetail,p*.108+vec2(-.008,.013)*uTime).rgb;
    float young=1.-smoothstep(.06,.42,age);
    float envelope=1.-smoothstep(.68+(broad.g-.5)*.12,1.,side);
    float field=smoothstep(.22,.72,broad.r*.52+n.g*.31+m.r*.17);
    float grains=smoothstep(.32,.73,noiseMix);
    float lace=smoothstep(.36,.76,n.g*.42+m.r*.58);
    float inside=1.-smoothstep(.60,.97,side);
    float fill=inside*(.16+.39*field+.19*grains);
    float stern=young*(1.-smoothstep(.40,.92,side))*(.16+.24*lace);
    // Outer waves are broad, intermittent highlights, not a narrow line.
    float shoulderCenter=.64+(broad.g-.5)*.22+(n.r-.5)*.09;
    float shoulder=1.-smoothstep(.07,.34,abs(side-shoulderCenter));
    float crest=shoulder*(.10+.26*smoothstep(.30,.75,broad.g*.55+noiseMix*.45));
    float flecks=inside*smoothstep(.58,.85,m.g*.58+n.r*.42)*.12;
    float fade=(1.-smoothstep(.20,1.,age))*(1.-age*.23);
    float strength=pow(clamp(vPower,0.,1.),.52);
    float alpha=(fill+stern+crest+flecks)*envelope*fade*strength*clamp(vCap,0.,1.);
    vec2 rg=texture2D(uShoreDistance,p*uShoreScale+.5).rg;
    float shore=dot(rg,vec2(65280./65535.,255./65535.))*10.-2.;
    alpha*=smoothstep(-.10,.48,shore);
    alpha*=mix(.90,1.,clamp(uDetail,0.,1.));
    vec3 brightFoam=mix(uFoam,vec3(.93,.98,.96),.27+.29*young+.14*grains);
    // Curved ridges inside the moving V are carried by the historical
    // ribbon. Noise gently bends their phase and breaks their continuity.
    float phase=side*(8.2+vAge*12.0)+.72*sin(vAge*2.7+broad.r*4.2)+.55*(n.g-.5)-uTime*1.65;
    float rippleMask=smoothstep(.12,.32,side)*(1.-smoothstep(.88,1.,side));
    float ridgeLife=(1.-smoothstep(.56,1.,age))*clamp(vCap,0.,1.);
    vec2 relief=rippleRelief(phase,rippleMask*ridgeLife*strength*.32*smoothstep(-.10,.48,shore),.46+.54*field);
    float foamAlpha=clamp(alpha,0.,.86);
    // Vary brightness within existing foam as waves pass underneath.
    brightFoam*=1.+.10*(relief.x-relief.y);
    vec4 shaded=blendRelief(brightFoam,foamAlpha,relief,uDeep,uSky);
    // Carry a faint continuation of the side crests into the youngest
    // shoulders of the wake. Keep the approved white stern core intact.
    float shoulderMask=smoothstep(.43,.64,side)*(1.-smoothstep(.85,1.,side));
    float shoulderLife=1.-smoothstep(.20,.72,age);
    float paleAmount=.12*crestAeration(phase,field,grains)*shoulderMask*shoulderLife*ridgeLife*strength*smoothstep(-.10,.48,shore);
    vec3 paleFoam=mix(mix(uDeep,uSky,.36),brightFoam,.78);
    gl_FragColor=overPaleFoam(shaded,paleFoam,paleAmount);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

/** One ocean surface and bounded wake ribbons; no render targets. */
export function createOcean(scene) {
  const day = WATER_PALETTES.day;
  const uniforms = {
    uTime: {value:0},
    uFogRange:{value:new T.Vector2(86,205)},
    uSwell: {value:day.swell},
    uShoreDistance: {value:createShoreDistanceTexture()},
    uShoreScale: {value:1/(SHORE_EXTENT*2)},
    uDetail:{value:.65},
    uWaterDetail:{value:waterDetailTexture()},
    uDeep: {value:new T.Color(day.deep)},
    uShallow: {value:new T.Color(day.shallow)},
    uSky: {value:new T.Color(day.sky)},
    uSun: {value:new T.Color(day.sun)},
    uLightDirection: {value:new T.Vector3(...day.light).normalize()}
  };
  function surfaceGeometry(segments) {
    const extent=WORLD_LIMIT+200,geo=new T.PlaneGeometry(extent*2,extent*2,segments,segments).rotateX(-Math.PI/2);
    const p=geo.attributes.position,inner=WORLD_LIMIT+12;
    const stretch=x=>{const a=Math.abs(x)/extent;return Math.sign(x)*(a<=.78?a/.78*inner:inner+(extent-inner)*Math.pow((a-.78)/.22,1.55));};
    for(let i=0;i<p.count;i++)p.setXYZ(i,stretch(p.getX(i)),0,stretch(p.getZ(i)));
    p.needsUpdate=true;geo.computeBoundingSphere();return geo;
  }
  const surface = new T.Mesh(surfaceGeometry(128), new T.ShaderMaterial({
    uniforms, vertexShader, fragmentShader:refinedFragmentShader
  }));
  surface.name='Ocean';
  surface.frustumCulled=false;
  scene.add(surface);

  const foamColor={value:new T.Color('#cce8df')};
  const trailDetail={value:.65},trailLift={value:.17};
  const trailMaterial=new T.ShaderMaterial({
    uniforms:{uTime:uniforms.uTime,uSwell:uniforms.uSwell,uFoam:foamColor,uWaterDetail:uniforms.uWaterDetail,
      uShoreDistance:uniforms.uShoreDistance,uShoreScale:uniforms.uShoreScale,uDetail:trailDetail,uLift:trailLift,uDeep:uniforms.uDeep,uSky:uniforms.uSky},
    vertexShader:trailVertexShader,fragmentShader:trailFragmentShader,transparent:true,depthWrite:false,side:T.DoubleSide,
    polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-2
  });
  function makeWake(){
    const n=WAKE_ROWS*WAKE_COLS,geometry=new T.BufferGeometry(),history=createWakeHistory();
    const positions=new Float32Array(n*3),uv=new Float32Array(n*2),ages=new Float32Array(n),powers=new Float32Array(n),caps=new Float32Array(n);
    const indices=new Uint16Array((WAKE_ROWS-1)*(WAKE_COLS-1)*6);
    for(const [name,array,size] of [['position',positions,3],['uv',uv,2],['aAge',ages,1],['aPower',powers,1],['aCap',caps,1]]){
      geometry.setAttribute(name,new T.BufferAttribute(array,size).setUsage(T.DynamicDrawUsage));
    }
    geometry.setIndex(new T.BufferAttribute(indices,1).setUsage(T.DynamicDrawUsage));geometry.setDrawRange(0,0);
    const wake=new T.Mesh(geometry,trailMaterial);wake.name='World-space foam ribbon';wake.renderOrder=2;wake.frustumCulled=false;wake.visible=false;scene.add(wake);
    function refresh(){
      const count=history.write(positions,uv,ages,powers,indices,caps);geometry.setDrawRange(0,count);wake.visible=count>0;
      if(count){for(const attr of Object.values(geometry.attributes))attr.needsUpdate=true;geometry.index.needsUpdate=true;}
    }
    return {wake,history,refresh,reset(){history.reset();geometry.setDrawRange(0,0);wake.visible=false;}};
  }
  const playerWake=makeWake(),enemyWakes=Array.from({length:ENEMY_SPAWNS.length},makeWake);
  // Replace the former contact ellipse; one shared geometry and program,
  // with independent speed uniforms per vessel. No extra draw per ship.
  const contactGeo=new T.PlaneGeometry(4.9,12.4,12,26).rotateX(-Math.PI/2);
  const contacts=Array.from({length:1+ENEMY_SPAWNS.length},()=>{
    const material=new T.ShaderMaterial({
      uniforms:{uTime:uniforms.uTime,uSwell:uniforms.uSwell,uLift:trailLift,uFoam:foamColor,
        uWaterDetail:uniforms.uWaterDetail,uShoreDistance:uniforms.uShoreDistance,uShoreScale:uniforms.uShoreScale,
        uPower:{value:0},uReverse:{value:1},uDeep:uniforms.uDeep,uSky:uniforms.uSky},
      vertexShader:contactVertexShader,fragmentShader:contactFragmentShader,transparent:true,depthWrite:false,
      side:T.DoubleSide,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-2
    });
    const m=new T.Mesh(contactGeo,material);m.visible=false;m.renderOrder=1;scene.add(m);
    return {mesh:m,known:false,x:0,z:0,power:0};
  });
  function resetContact(slot){
    slot.known=false;slot.power=0;slot.mesh.material.uniforms.uPower.value=0;slot.mesh.visible=false;
  }
  function updateContact(slot,ship,speed,dt,enabled){
    const m=slot.mesh;
    if(!enabled||!ship||ship.visible===false){resetContact(slot);return;}
    const {x,z}=ship.position;
    if(dt>0){
      const distance=slot.known?Math.hypot(x-slot.x,z-slot.z):0;
      const actual=distance<=Math.max(3,dt*16)?distance/dt:0;
      const target=Math.abs(speed)>.30?Math.min(1,actual/8.5):0;
      slot.power+=(target-slot.power)*(1-Math.exp(-dt*12));
    }
    slot.x=x;slot.z=z;slot.known=true;
    const u=m.material.uniforms;u.uPower.value=slot.power;
    if(Math.abs(speed)>.30)u.uReverse.value=speed<0?-1:1;
    m.position.set(x,0,z);m.rotation.y=ship.rotation.y;m.visible=true;
  }
  let quality='medium';
  const waterTargets=Object.fromEntries(Object.entries(WATER_PALETTES).map(([id,p])=>[id,{...p,deepColor:new T.Color(p.deep),shallowColor:new T.Color(p.shallow),skyColor:new T.Color(p.sky),sunColor:new T.Color(p.sun),direction:new T.Vector3(...p.light).normalize(),foam:new T.Color(id==='night'?'#638f9e':id==='storm'?'#aac8c3':'#cce8df')} ]));
  let waterTarget=waterTargets.day;
  function advanceWater(dt,immediate=false){
    const p=waterTarget,k=immediate?1:1-Math.exp(-Math.max(0,dt)*1.8);
    uniforms.uDeep.value.lerp(p.deepColor,k);uniforms.uShallow.value.lerp(p.shallowColor,k);uniforms.uSky.value.lerp(p.skyColor,k);uniforms.uSun.value.lerp(p.sunColor,k);uniforms.uLightDirection.value.lerp(p.direction,k).normalize();
    uniforms.uSwell.value+=(p.swell-uniforms.uSwell.value)*k;foamColor.value.lerp(p.foam,k);
  }
  // Reuse the same surface sampler for the visual hull only; navigation stays flat.
  function alignShip(ship,time){
    const visual=ship?.userData?.visual;if(!visual)return;
    const {x,z}=ship.position,heading=ship.rotation.y,dx=Math.sin(heading),dz=Math.cos(heading),amount=uniforms.uSwell.value;
    const h=(a,b)=>waveHeight(a,b,time,amount);
    const front=h(x+dx*2.05,z+dz*2.05),back=h(x-dx*2.05,z-dz*2.05);
    const right=h(x+dz*.82,z-dx*.82),left=h(x-dz*.82,z+dx*.82);
    visual.position.y=h(x,z)*.65+(front+back+right+left)*.0875+visual.position.y*.20;
    visual.rotation.x=-Math.atan2(front-back,4.1)+visual.rotation.x*.25;
    visual.rotation.z=Math.atan2(right-left,1.64)+visual.rotation.z*.65;
  }
  function moveWake(slot,ship,speed,dt,enabled=true){
    const active=enabled&&!!ship&&ship.visible!==false;
    slot.history.update(dt,ship?.position.x??0,ship?.position.z??0,ship?.rotation.y??0,speed,active);
    slot.refresh();
  }

  return {
    alignShip,
    resetWakes(){for(const slot of [playerWake,...enemyWakes])slot.reset();for(const slot of contacts)resetContact(slot);},
    probeShaders(draw){
      const meshes=[playerWake.wake,contacts[0].mesh],previous=meshes.map(m=>m.visible);
      const geo=playerWake.wake.geometry,range=geo.drawRange.count;
      try{playerWake.wake.visible=true;geo.setDrawRange(0,6);contacts[0].mesh.visible=quality!=='low';draw();}
      finally{geo.setDrawRange(0,range);meshes.forEach((m,i)=>m.visible=previous[i]);}
    },
    update(dt,time,player,speed=0,enemies=[]) {
      uniforms.uTime.value=time;advanceWater(dt);
      if(scene.fog)uniforms.uFogRange.value.set(scene.fog.near,scene.fog.far);
      moveWake(playerWake,player,speed,dt);
      for(let i=0;i<contacts.length;i++){
        const e=i===0?null:enemies[i-1],ship=i===0?player:e?.ship;
        updateContact(contacts[i],ship,i===0?speed:e?.speed||0,dt,quality!=='low'&&(i===0||!!e&&e.hp>0));
      }
      for(let i=0;i<enemyWakes.length;i++){const e=enemies[i];moveWake(enemyWakes[i],e?.ship,e?.speed||0,dt,quality!=='low'&&!!e&&e.hp>0);}
    },
    setQuality(level) {
      if (quality===level) return;
      quality=level;
      surface.material.fragmentShader=level==='low'?fragmentShader:refinedFragmentShader;
      surface.material.needsUpdate=true;
      trailDetail.value=level==='low'?0:level==='medium'?.65:1;
      // The ocean is tessellated coarsely at low quality. A small lift
      // covers the gap between its linear triangles and the analytic waves.
      // Depth testing stays enabled so hulls and terrain can still occlude foam.
      trailLift.value=level==='low'?.43:level==='medium'?.17:level==='high'?.105:.085;
      if(level==='low'){for(const slot of enemyWakes)slot.reset();for(const slot of contacts)resetContact(slot);}
      uniforms.uDetail.value=level==='ultra'?1.1:level==='high'?1:level==='medium'?.65:0;
      const previous=surface.geometry;
      surface.geometry=surfaceGeometry(level==='ultra'?256:level==='high'?192:level==='low'?64:128);
      previous.dispose();
    },
    setWeather(id,immediate=false) {
      waterTarget=waterTargets[id]||waterTargets.day;
      advanceWater(0,immediate);
      if(immediate&&scene.fog)uniforms.uFogRange.value.set(scene.fog.near,scene.fog.far);
    }
  };
}
