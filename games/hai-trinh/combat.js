import * as T from '../../shared/three.js';

const MAX_SHOTS = 64;
const MAX_PARTICLES = 384;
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
    spin: 0, rotation: 0, r: 1, g: 1, b: 1,
  }));
  let particleLimit = PARTICLE_LIMIT.medium;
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

  function emit(position, {
    count, tint, speed = 1, rise = 1, from = 0.14, to = 0.04,
    life = 0.7, alpha = 0.9, gravity = -3, stretch = 1,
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
        vx: Math.sin(angle) * travel, vz: Math.cos(angle) * travel,
        vy: rise * (0.55 + random() * 0.7), total: life * (0.8 + random() * 0.4),
        life: 0, from: from * (0.75 + random() * 0.5), to,
        alpha, gravity, stretch, spin: (random() - 0.5) * 4,
        rotation: angle, r: color.r * shade, g: color.g * shade, b: color.b * shade,
      });
      p.life = p.total;
    }
  }

  function burst(position, kind = 'splash') {
    if (kind === 'treasure') {
      emit(position, { count: 28, tint: 0xffd26e, speed: 2.9, rise: 3.8, from: 0.15, to: 0.03, life: 1.05, gravity: -4 });
    } else if (kind === 'explosion') {
      emit(position, { count: 30, tint: 0xffad48, speed: 4.1, rise: 3.2, from: 0.38, to: 0.13, life: 0.72, gravity: -1.5 });
      emit(position, { count: 23, tint: 0x666d6a, speed: 1.5, rise: 1.8, from: 0.32, to: 1.08, life: 1.7, alpha: 0.52, gravity: 0.1 });
    } else if (kind === 'hit') {
      emit(position, { count: 17, tint: 0xcaa174, speed: 2.4, rise: 2.6, from: 0.16, to: 0.05, life: 0.7, gravity: -5 });
      emit(position,{count:9,tint:0xffbd63,speed:3.7,rise:2.1,from:.085,to:.015,life:.35,gravity:-7,stretch:2.2});
      emit(position, { count: 8, tint: 0xe7d9bd, speed: 0.8, rise: 1.1, from: 0.2, to: 0.6, life: 0.6, alpha: 0.55, gravity: 0 });
    } else if (kind === 'muzzle') {
      emit(position, { count: 8, tint: 0xffd88f, speed: 1.5, rise: 0.4, from: 0.3, to: 0.02, life: 0.16, gravity: 0 });
      emit(position, { count: 14, tint: 0xb9b6aa, speed: 0.85, rise: 1.1, from: 0.24, to: 0.82, life: 0.95, alpha: 0.58, gravity: 0.15 });
    } else {
      emit(position, { count: 20, tint: 0xc6eee5, speed: 2.4, rise: 3.6, from: 0.12, to: 0.03, life: 0.65, gravity: -9, stretch: 1.9 });
    }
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
      transform.rotation.set(0, 0, 0);
      transform.scale.set(1, 1, 1);
      transform.updateMatrix();
      shotMesh.setMatrixAt(shotCount, transform.matrix);
      color.set(shot.hostile ? 0xb35b39 : 0x302a25);
      shotMesh.setColorAt(shotCount, color);
      shotCount++;
    }
    shotMesh.count = shotCount;
    shotMesh.instanceMatrix.needsUpdate = true;
    if (shotMesh.instanceColor) shotMesh.instanceColor.needsUpdate = true;

    let particleCount = 0;
    for (let i = 0; i < particleLimit; i++) {
      const p = particles[i];
      if (!p.active) continue;
      const remaining = p.life / p.total;
      const size = T.MathUtils.lerp(p.to, p.from, remaining);
      transform.position.set(p.x, p.y, p.z);
      transform.rotation.set(p.rotation * 0.7, p.rotation, p.rotation * 0.4);
      transform.scale.set(size, size * p.stretch, size);
      transform.updateMatrix();
      particleMesh.setMatrixAt(particleCount, transform.matrix);
      color.setRGB(p.r, p.g, p.b);
      particleMesh.setColorAt(particleCount, color);
      alphaAttribute.setX(particleCount, p.alpha * Math.min(1, remaining * 2));
      particleCount++;
    }
    particleMesh.count = particleCount;
    particleMesh.instanceMatrix.needsUpdate = true;
    particleMesh.instanceColor.needsUpdate = true;
    alphaAttribute.needsUpdate = true;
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
      const drag = Math.exp(-elapsed * 0.65);
      p.vx *= drag;
      p.vz *= drag;
      p.rotation += p.spin * elapsed;
    }
    syncMeshes();
  }

  return {
    fire, update, burst,
    clear() {
      for (const shot of shots) shot.active = false;
      for (const particle of particles) particle.active = false;
      shotMesh.count = 0;
      particleMesh.count = 0;
    },
    setQuality(level) {
      particleLimit = PARTICLE_LIMIT[level] || PARTICLE_LIMIT.medium;
      particleCursor %= particleLimit;
      for (let i = particleLimit; i < MAX_PARTICLES; i++) particles[i].active = false;
      syncMeshes();
    },
    get activeShots() { return shots.reduce((count, shot) => count + Number(shot.active), 0); },
  };
}
