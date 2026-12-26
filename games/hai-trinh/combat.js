import * as T from '../../shared/three.js';

const MAX_SHOTS = 64;
const MAX_PARTICLES = 384;
const MAX_SOFT=192;
const SOFT_LIMIT={low:40,medium:96,high:144,ultra:192};
const SHOT_SPEED = 26;
const SHOT_RANGE = 52;
const SHIP_RADIUS = 1.9;
const SHOT_RADIUS = 0.13;
const PARTICLE_LIMIT = { low: 96, medium: 240, high: MAX_PARTICLES, ultra: MAX_PARTICLES };

/** Return the first contact along a segment and an XZ circle, or Infinity. */
function circleContact(x, z, dx, dz, target, radius) {
  const ox = x - target.x, oz = z - target.z;
  const c = ox * ox + oz * oz - radius * radius;
  if (c <= 0) return 0;
  const a = dx * dx + dz * dz;
  if (a < 1e-12) return Infinity;
  const b = ox * dx + oz * dz;
  const disc = b * b - a * c;
  if (disc < 0) return Infinity;
  const t = (-b - Math.sqrt(disc)) / a;
  return t >= 0 && t <= 1 ? t : Infinity;
}

/** Bounded projectile and effect pools: no meshes are allocated during play. */
export function createCombat(scene, {
  blocked = () => false,
  onPlayerHit = () => {},
  onEnemyHit = () => {},
  onFire = () => {},
} = {}) {
  const shots = Array.from({ length: MAX_SHOTS }, () => ({ active: false, x: 0, z: 0, dx: 0, dz: 1, remaining: 0, hostile: false }));
  const particles = Array.from({ length: MAX_PARTICLES }, () => ({
    active: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0,
    life: 0, total: 0, from: 0, to: 0, alpha: 0, gravity: 0, stretch: 1,
    spin: 0, rotation: 0, r: 1, g: 1, b: 1, soft:false, floor:0,
  }));
  let particleLimit = PARTICLE_LIMIT.medium, softLimit=SOFT_LIMIT.medium;
  let damageTimers=new WeakMap();
  let particleCursor = 0;
  let shotCursor = 0;
  let rng = 39031;
  const random = () => { rng = (Math.imul(rng, 1664525) + 1013904223) >>> 0; return rng / 4294967296; };
  const transform = new T.Object3D();
  const color = new T.Color();
  const impact = new T.Vector3();

  const shotMesh = new T.InstancedMesh(
    new T.SphereGeometry(SHOT_RADIUS, 8, 6),
    new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.55, metalness: 0.2 }),
    MAX_SHOTS,
  );
  shotMesh.name = 'Cannonballs';
  shotMesh.frustumCulled = false;
  shotMesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
  shotMesh.count = 0;
  scene.add(shotMesh);

  const particleGeometry = new T.IcosahedronGeometry(1, 0);
  const alphaAttribute = new T.InstancedBufferAttribute(new Float32Array(MAX_PARTICLES), 1);
  alphaAttribute.setUsage(T.DynamicDrawUsage);
  particleGeometry.setAttribute('effectAlpha', alphaAttribute);
  const particleMaterial = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    vertexShader: `
      attribute float effectAlpha;
      varying vec3 vEffectColor;
      varying float vEffectAlpha;
      void main() {
        vEffectColor = instanceColor;
        vEffectAlpha = effectAlpha;
        gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      varying vec3 vEffectColor;
      varying float vEffectAlpha;
      void main() {
        gl_FragColor = vec4(vEffectColor, vEffectAlpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
  const particleMesh = new T.InstancedMesh(particleGeometry, particleMaterial, MAX_PARTICLES);
  particleMesh.name = 'Pooled battle effects';
  particleMesh.frustumCulled = false;
  particleMesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
  // Allocate the instance color buffer before the first shader compilation.
  particleMesh.setColorAt(0, new T.Color(0xffffff));
  particleMesh.instanceColor.setUsage(T.DynamicDrawUsage);
  particleMesh.count = 0;
  scene.add(particleMesh);
  // A single procedural soft sprite, shared by smoke, flame and spray.
  // Billboard orientation is calculated in view space in the vertex shader.
  const n=64,texels=new Uint8Array(n*n*4);
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    const u=(x+.5)/n*2-1,v=(y+.5)/n*2-1;
    const edge=Math.hypot(u,v)+.07*Math.sin(u*11+v*5)*Math.cos(v*9-u*4);
    const t=Math.max(0,1-edge),alpha=t*t*(3-2*t);
    const i=(y*n+x)*4;texels[i]=texels[i+1]=texels[i+2]=255;texels[i+3]=Math.round(alpha*255);
  }
  const softMap=new T.DataTexture(texels,n,n,T.RGBAFormat);
  softMap.minFilter=softMap.magFilter=T.LinearFilter;softMap.needsUpdate=true;
  const softGeo=new T.PlaneGeometry(2,2);
  const softAlpha=new T.InstancedBufferAttribute(new Float32Array(MAX_SOFT),1).setUsage(T.DynamicDrawUsage);
  softGeo.setAttribute('effectAlpha',softAlpha);
  const softMaterial=new T.ShaderMaterial({
    uniforms:{uSoftMap:{value:softMap}},transparent:true,depthWrite:false,side:T.DoubleSide,
    vertexShader:`
      attribute float effectAlpha;
      varying vec2 vUV;
      varying vec3 vEffectColor;
      varying float vEffectAlpha;
      void main(){
        vUV=uv;vEffectColor=instanceColor;vEffectAlpha=effectAlpha;
        vec4 center=modelViewMatrix*instanceMatrix*vec4(0.,0.,0.,1.);
        vec2 size=vec2(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz));
        center.xy+=position.xy*size;
        gl_Position=projectionMatrix*center;
      }
    `,
    fragmentShader:`
      uniform sampler2D uSoftMap;
      varying vec2 vUV;
      varying vec3 vEffectColor;
      varying float vEffectAlpha;
      void main(){
        float a=texture2D(uSoftMap,vUV).a*vEffectAlpha;
        if(a<.006)discard;
        gl_FragColor=vec4(vEffectColor,a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `
  });
  const softMesh=new T.InstancedMesh(softGeo,softMaterial,MAX_SOFT);
  softMesh.name='Soft smoke, flame and spray';softMesh.frustumCulled=false;softMesh.renderOrder=4;
  softMesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
  softMesh.setColorAt(0,new T.Color(0xffffff));softMesh.instanceColor.setUsage(T.DynamicDrawUsage);
  softMesh.count=0;scene.add(softMesh);

  function emit(position, {
    count, tint, speed = 1, rise = 1, from = 0.14, to = 0.04,
    life = 0.7, alpha = 0.9, gravity = -3, stretch = 1, soft=false, floor=0, biasX=0,biasZ=0,
  }) {
    const n = Math.max(1, Math.round(count * particleLimit / MAX_PARTICLES));
    color.set(tint);
    for (let i = 0; i < n; i++) {
      const p = particles[particleCursor];
      particleCursor = (particleCursor + 1) % particleLimit;
      const angle = random() * Math.PI * 2;
      const travel = speed * (0.25 + random() * 0.75);
      const shade = 0.82 + random() * 0.3;
      Object.assign(p, {
        active: true, x: position.x, y: position.y, z: position.z,
        vx: Math.sin(angle) * travel+biasX, vz: Math.cos(angle) * travel+biasZ,
        vy: rise * (0.55 + random() * 0.7), total: life * (0.8 + random() * 0.4),
        life: 0, from: from * (0.75 + random() * 0.5), to,
        alpha, gravity, stretch, soft, floor, spin: (random() - 0.5) * 4,
        rotation: angle, r: color.r * shade, g: color.g * shade, b: color.b * shade,
      });
      p.life = p.total;
    }
  }

  function burst(position, kind = 'splash') {
    if (kind === 'treasure') {
      emit(position, { count: 28, tint: 0xffd26e, speed: 2.9, rise: 3.8, from: 0.15, to: 0.03, life: 1.05, gravity: -4 });
    } else if (kind === 'explosion') {
      emit(position,{count:5,tint:0xffe6aa,speed:.8,rise:.8,from:1.10,to:1.80,life:.20,alpha:1,gravity:0,soft:true});
      emit(position,{count:23,tint:0xff8c32,speed:3.3,rise:2.6,from:.55,to:1.05,life:.65,alpha:.91,gravity:-.8,soft:true});
      emit(position,{count:24,tint:0x454947,speed:1.65,rise:2.4,from:.55,to:1.65,life:2.4,alpha:.66,gravity:.08,soft:true});
      emit(position,{count:24,tint:0x9e6d3e,speed:5.0,rise:4.7,from:.16,to:.065,life:1.05,gravity:-8,stretch:3.2});
      emit(position,{count:12,tint:0xffce68,speed:5.7,rise:3.4,from:.065,to:.012,life:.57,gravity:-6,stretch:3.0});
    } else if (kind === 'hit') {
      emit(position,{count:4,tint:0xffe2a0,speed:.5,rise:.4,from:.55,to:.85,life:.15,alpha:.94,gravity:0,soft:true});
      emit(position,{count:22,tint:0xc19869,speed:3.6,rise:3.3,from:.13,to:.055,life:.90,gravity:-7,stretch:3.1});
      emit(position,{count:12,tint:0xffb64c,speed:4.8,rise:2.9,from:.07,to:.012,life:.40,gravity:-7,stretch:2.6});
      emit(position,{count:13,tint:0x666058,speed:1.0,rise:1.5,from:.26,to:.95,life:1.35,alpha:.61,gravity:0,soft:true});
    } else if (kind === 'muzzle') {
      emit(position,{count:5,tint:0xffd88f,speed:1.7,rise:.4,from:.43,to:.13,life:.14,gravity:0,soft:true});
      emit(position,{count:14,tint:0xc2bdb2,speed:1.0,rise:1.0,from:.28,to:1.0,life:1.2,alpha:.61,gravity:.05,soft:true});
    } else if(kind==='sink'){
      emit(position,{count:13,tint:0xc7e9e3,speed:2.3,rise:1.25,from:.28,to:.80,life:.8,alpha:.56,gravity:-1.3,soft:true});
      emit(position,{count:10,tint:0xaad7da,speed:2.8,rise:2.2,from:.075,to:.018,life:.50,gravity:-8,stretch:2.5});
    } else {
      emit(position,{count:20,tint:0xc6eee5,speed:2.4,rise:3.6,from:.12,to:.03,life:.65,gravity:-9,stretch:1.9});
      emit(position,{count:7,tint:0xd9f2ee,speed:1.8,rise:.65,from:.22,to:.68,life:.55,alpha:.48,gravity:-1.4,soft:true});
    }
  }

  // Continuous cosmetic damage effects. WeakMap state is cleared on restart.
  const damagePoint=new T.Vector3();
  function damage(ship,fraction,dt,sinking=false){
    if(!ship?.visible||!(dt>0)||(!sinking&&fraction>.67))return;
    const interval=sinking?.32:fraction<=.34?.23:.48;
    let timer=(damageTimers.get(ship)||0)-dt;
    if(timer>0){damageTimers.set(ship,timer);return;}
    damageTimers.set(ship,interval);
    const x=(random()-.5)*.8,z=-.8+random()*1.7,h=ship.rotation.y;
    damagePoint.set(ship.position.x+x*Math.cos(h)+z*Math.sin(h),Math.max(.15,ship.position.y+1.15),ship.position.z-x*Math.sin(h)+z*Math.cos(h));
    if(sinking){
      damagePoint.y=.13;burst(damagePoint,'sink');return;
    }
    emit(damagePoint,{count:fraction<=.34?4:2,tint:0x414844,speed:.42,rise:1.35,from:.32,to:1.1,life:1.9,alpha:.53,gravity:.12,soft:true,biasX:.38,biasZ:-.16});
    if(fraction<=.34)emit(damagePoint,{count:2,tint:0xff9a42,speed:.34,rise:.72,from:.28,to:.14,life:.47,alpha:.83,gravity:0,soft:true});
  }

  // Sampling is bounded by the maximum projectile range; refine the first
  // blocked interval so terrain intercepts shots before a ship behind it.
  function obstacleContact(x, z, dx, dz) {
    if (blocked(x, z, SHOT_RADIUS)) return 0;
    const steps = Math.max(1, Math.ceil(Math.hypot(dx, dz) / 0.32));
    for (let i = 1; i <= steps; i++) {
      let end = i / steps;
      if (!blocked(x + dx * end, z + dz * end, SHOT_RADIUS)) continue;
      let start = (i - 1) / steps;
      for (let j = 0; j < 6; j++) {
        const mid = (start + end) / 2;
        if (blocked(x + dx * mid, z + dz * mid, SHOT_RADIUS)) end = mid;
        else start = mid;
      }
      return end;
    }
    return Infinity;
  }

  function syncMeshes() {
    let shotCount = 0;
    for (const shot of shots) {
      if (!shot.active) continue;
      transform.position.set(shot.x, 0.83, shot.z);
      transform.rotation.set(0,Math.atan2(shot.dx,shot.dz),0);
      transform.scale.set(1.14,1.14,1.65);
      transform.updateMatrix();
      shotMesh.setMatrixAt(shotCount, transform.matrix);
      color.set(shot.hostile ? 0xe9a062 : 0x746550);
      shotMesh.setColorAt(shotCount, color);
      shotCount++;
    }
    shotMesh.count = shotCount;
    shotMesh.instanceMatrix.needsUpdate = true;
    if (shotMesh.instanceColor) shotMesh.instanceColor.needsUpdate = true;

    let particleCount = 0,softCount=0;
    for (let i = 0; i < particleLimit; i++) {
      const p = particles[i];
      if (!p.active) continue;
      const remaining = p.life / p.total;
      const size = T.MathUtils.lerp(p.to, p.from, remaining);
      transform.position.set(p.x, p.y, p.z);
      transform.rotation.set(p.rotation * 0.7, p.rotation, p.rotation * 0.4);
      transform.scale.set(size, size * p.stretch, size);
      transform.updateMatrix();
      color.setRGB(p.r,p.g,p.b);
      const opacity=p.alpha*Math.min(1,remaining*2);
      if(p.soft){
        if(softCount>=softLimit)continue;
        softMesh.setMatrixAt(softCount,transform.matrix);softMesh.setColorAt(softCount,color);
        softAlpha.setX(softCount,opacity);softCount++;
      }else{
        particleMesh.setMatrixAt(particleCount,transform.matrix);particleMesh.setColorAt(particleCount,color);
        alphaAttribute.setX(particleCount,opacity);particleCount++;
      }
    }
    particleMesh.count = particleCount;
    particleMesh.instanceMatrix.needsUpdate = true;
    particleMesh.instanceColor.needsUpdate = true;
    alphaAttribute.needsUpdate = true;
    softMesh.count=softCount;softMesh.instanceMatrix.needsUpdate=true;softMesh.instanceColor.needsUpdate=true;softAlpha.needsUpdate=true;
  }

  function fire(ship, heading, hostile = false) {
    let slot = null;
    for (let i = 0; i < MAX_SHOTS; i++) {
      const index = (shotCursor + i) % MAX_SHOTS;
      if (!shots[index].active) { slot = shots[index]; shotCursor = (index + 1) % MAX_SHOTS; break; }
    }
    if (!slot) return false;
    const dx = Math.sin(heading), dz = Math.cos(heading);
    const muzzleDistance = 3.1;
    impact.set(ship.position.x + dx * muzzleDistance, 1.1, ship.position.z + dz * muzzleDistance);
    burst(impact, 'muzzle');
    onFire(hostile);
    const obstruction = obstacleContact(ship.position.x, ship.position.z, dx * muzzleDistance, dz * muzzleDistance);
    if (Number.isFinite(obstruction)) {
      impact.set(ship.position.x + dx * muzzleDistance * obstruction, 0.16, ship.position.z + dz * muzzleDistance * obstruction);
      burst(impact, 'splash');
      syncMeshes();
      return true;
    }
    Object.assign(slot, {
      active: true, x: impact.x, z: impact.z, dx, dz,
      remaining: SHOT_RANGE, hostile,
    });
    syncMeshes();
    return true;
  }

  function update(dt, player, enemies = []) {
    const elapsed = Number.isFinite(dt) ? Math.max(0, dt) : 0;
    for (const shot of shots) {
      if (!shot.active || elapsed === 0) continue;
      const travel = Math.min(SHOT_SPEED * elapsed, shot.remaining);
      const dx = shot.dx * travel, dz = shot.dz * travel;
      const terrainT = obstacleContact(shot.x, shot.z, dx, dz);
      let targetT = Infinity;
      let targetEnemy = null;
      if (shot.hostile && player && player.visible !== false) {
        targetT = circleContact(shot.x, shot.z, dx, dz, player.position, SHIP_RADIUS);
      } else if (!shot.hostile) {
        for (const enemy of enemies) {
          if (enemy.hp <= 0 || !enemy.ship?.visible) continue;
          const hit = circleContact(shot.x, shot.z, dx, dz, enemy.ship.position, SHIP_RADIUS);
          if (hit < targetT) { targetT = hit; targetEnemy = enemy; }
        }
      }
      const contact = Math.min(terrainT, targetT);
      if (Number.isFinite(contact)) {
        impact.set(shot.x + dx * contact, terrainT <= targetT ? 0.15 : 0.9, shot.z + dz * contact);
        shot.active = false;
        if (terrainT <= targetT) burst(impact, 'splash');
        else {
          burst(impact, 'hit');
          if (shot.hostile) onPlayerHit(10);
          else if (targetEnemy) onEnemyHit(targetEnemy, 1);
        }
        continue;
      }
      shot.x += dx;
      shot.z += dz;
      shot.remaining -= travel;
      if (shot.remaining <= 1e-6) {
        shot.active = false;
        impact.set(shot.x, 0.15, shot.z);
        burst(impact, 'splash');
      }
    }
    for (let i = 0; i < particleLimit; i++) {
      const p = particles[i];
      if (!p.active) continue;
      p.life -= elapsed;
      if (p.life <= 0) { p.active = false; continue; }
      p.x += p.vx * elapsed;
      p.z += p.vz * elapsed;
      p.y += p.vy * elapsed;
      p.vy += p.gravity * elapsed;
      if(p.y<-.12){p.active=false;continue;}
      const drag = Math.exp(-elapsed * 0.65);
      p.vx *= drag;
      p.vz *= drag;
      p.rotation += p.spin * elapsed;
    }
    syncMeshes();
  }

  return {
    fire, update, burst, damage,
    probeShaders(draw){const a=particleMesh.count,b=softMesh.count;try{particleMesh.count=softMesh.count=1;draw();}finally{particleMesh.count=a;softMesh.count=b;}},
    clear() {
      for (const shot of shots) shot.active = false;
      for (const particle of particles) particle.active = false;
      shotMesh.count = 0;
      particleMesh.count = 0;softMesh.count=0;damageTimers=new WeakMap();
    },
    setQuality(level) {
      particleLimit = PARTICLE_LIMIT[level] || PARTICLE_LIMIT.medium;
      softLimit=SOFT_LIMIT[level]||SOFT_LIMIT.medium;
      particleCursor %= particleLimit;
      for (let i = particleLimit; i < MAX_PARTICLES; i++) particles[i].active = false;
      syncMeshes();
    },
    get activeEffects(){return particleMesh.count+softMesh.count;},
    get activeShots() { return shots.reduce((count, shot) => count + Number(shot.active), 0); },
  };
}
