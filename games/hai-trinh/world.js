import * as T from '../../shared/three.js';
import { ISLANDS, coastlineRadius } from './config.js';

// Every island uses the same coastline as the water shader and navigation code.
// Small props are collected into instanced batches, instead of hundreds of draws.
const TAU = Math.PI * 2;
const box = new T.BoxGeometry(1, 1, 1);
const cylinder = new T.CylinderGeometry(1, 1, 1, 8);
const cone = new T.ConeGeometry(1, 1, 8);
const stone = new T.IcosahedronGeometry(1, 0);
const leaf = new T.IcosahedronGeometry(1, 1);

function material(color, more = {}) {
  return new T.MeshStandardMaterial({ color, roughness: .88, flatShading: true, ...more });
}
const mats = {
  bark: material(0x76513a), dark: material(0x34433d), timber: material(0x9e7750),
  deck: material(0xc3a777), stone: material(0x7d8c85), paleStone: material(0xb3b4a1),
  green: material(0x5e854d), lightGreen: material(0x8eaa60), deepGreen: material(0x3f7058),
  plaster: material(0xe4cf9f), white: material(0xede0bd), roof: material(0xab6650),
  teal: material(0x427e7d), window: material(0xe2a954, { emissive: 0xffc475, emissiveIntensity: .35 }),
  canvas: material(0xe7d5ab, { side: T.DoubleSide }),
};

function seeded(seed) {
  let state = (seed + 1) * 51749;
  return () => { state = (state * 1664525 + 1013904223) >>> 0; return state / 4294967296; };
}

function put(parent, geometry, mat, x, y, z, sx = 1, sy = 1, sz = 1, ry = 0, rz = 0) {
  const mesh = new T.Mesh(geometry, mat);
  mesh.position.set(x, y, z);
  mesh.scale.set(sx, sy, sz);
  mesh.rotation.set(0, ry, rz);
  parent.add(mesh);
  return mesh;
}

function groupAt(parent, x, y, z, angle = 0, scale = 1) {
  const g = new T.Group();
  g.position.set(x, y, z);
  g.rotation.y = angle;
  g.scale.setScalar(scale);
  parent.add(g);
  return g;
}

// Central plateau height varies by island; beaches always meet water at y = 0.
function surface(island, x, z) {
  const angle = Math.atan2(z, x);
  const q = Math.min(1, Math.hypot(x, z) / coastlineRadius(island, angle));
  const hill = [2.4, 4.1, 3.1, 2.2, 2.8, 1.65, 3.8, 3.1][island.seed];
  const rise = T.MathUtils.smoothstep(1 - q, 0, .66);
  return .11 + rise * hill + Math.sin(angle * 3 + island.seed) * .17 * rise * q;
}

function terrain(island) {
  const segments = 56;
  const rings = [1.035, 1, .94, .84, .68, .47, .24];
  const positions = [], colors = [], indices = [];
  const shore = new T.Color(0xe7d0a1), wetSand = new T.Color(0xafb48c);
  const grass = new T.Color(0x76935a), hill = new T.Color(0x5f8054);
  for (let ring = 0; ring < rings.length; ring++) {
    for (let i = 0; i < segments; i++) {
      const a = i * TAU / segments;
      const r = coastlineRadius(island, a) * rings[ring];
      const x = Math.cos(a) * r, z = Math.sin(a) * r;
      const y = ring === 0 ? -.38 : ring === 1 ? .06 : surface(island, x, z);
      positions.push(x, y, z);
      const c = ring === 0 ? wetSand.clone() : ring < 3 ? shore.clone() : grass.clone().lerp(hill, ring / rings.length * .7);
      c.multiplyScalar(.96 + .055 * Math.sin(i * 1.93 + island.seed * 7 + ring));
      colors.push(c.r, c.g, c.b);
    }
  }
  const centerIndex = positions.length / 3;
  positions.push(0, surface(island, 0, 0), 0);
  colors.push(hill.r, hill.g, hill.b);
  for (let r = 0; r < rings.length - 1; r++) {
    for (let i = 0; i < segments; i++) {
      const a = r * segments + i, b = r * segments + (i + 1) % segments;
      const c = a + segments, d = b + segments;
      indices.push(a, c, b, b, c, d);
    }
  }
  for (let i = 0; i < segments; i++) {
    const a = (rings.length - 1) * segments + i;
    const b = (rings.length - 1) * segments + (i + 1) % segments;
    indices.push(a, centerIndex, b);
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function tree(parent, x, y, z, scale, angle, palm = false) {
  const g = groupAt(parent, x, y, z, angle, scale);
  if (palm) {
    put(g, cylinder, mats.bark, .12, 1.12, 0, .12, 2.35, .12, 0, -.10);
    put(g, cylinder, mats.bark, .28, 2.30, 0, .09, .3, .09);
    for (let i = 0; i < 6; i++) {
      const a = i * TAU / 6;
      const frond = put(g, leaf, i % 2 ? mats.green : mats.deepGreen,
        Math.sin(a) * .75 + .3, 2.55, Math.cos(a) * .75, .28, .10, 1.2, a);
      frond.rotation.x = .18;
    }
    put(g, stone, mats.bark, .23, 2.42, .16, .15, .16, .15);
  } else {
    put(g, cylinder, mats.bark, 0, .9, 0, .12, 1.9, .12);
    put(g, leaf, mats.deepGreen, -.43, 1.66, .05, .75, .9, .7, .4);
    put(g, leaf, mats.green, .38, 1.94, -.13, .85, 1.16, .72, 1.3);
    put(g, leaf, mats.lightGreen, -.04, 2.42, .08, .73, .94, .69, -.3);
  }
}

// A gabled roof is one shared geometry; windows and trim are instanced boxes.
const roofGeometry = (() => {
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute([
    -1, 0, -1, 1, 0, -1, 0, 1, -1,
    -1, 0, 1, 0, 1, 1, 1, 0, 1,
    -1, 0, -1, 0, 1, -1, 0, 1, 1, -1, 0, 1,
    0, 1, -1, 1, 0, -1, 1, 0, 1, 0, 1, 1,
  ], 3));
  geo.setIndex([0, 2, 1, 3, 5, 4, 6, 8, 7, 6, 9, 8, 10, 12, 11, 10, 13, 12]);
  geo.computeVertexNormals();
  return geo;
})();

function cottage(parent, x, y, z, angle, accent = mats.roof, scale = 1) {
  const g = groupAt(parent, x, y, z, angle, scale);
  put(g, box, mats.paleStone, 0, .13, 0, 2.3, .26, 1.8);
  put(g, box, mats.plaster, 0, 1.04, 0, 2.1, 1.7, 1.6);
  put(g, roofGeometry, accent, 0, 1.86, 0, 1.27, .88, 1.05);
  put(g, box, mats.bark, 0, .67, .82, .46, 1.08, .10);
  put(g, box, mats.window, -.65, 1.12, .83, .4, .45, .05);
  put(g, box, mats.window, .65, 1.12, .83, .4, .45, .05);
  for (const sign of [-1, 1]) {
    put(g, box, mats.teal, sign * .65, .86, .86, .52, .12, .14);
    put(g, box, mats.timber, sign * .65, 1.12, .87, .04, .47, .04);
    put(g, box, mats.bark, sign * 1.02, 1.03, .81, .10, 1.76, .11);
  }
  put(g, box, mats.paleStone, .65, 2.38, -.4, .3, .82, .3);
  put(g, box, mats.dark, .65, 2.80, -.4, .37, .1, .37);
  put(g, box, mats.deck, 0, .1, 1.10, .8, .15, .5);
}

function lighthouse(parent, x, y, z) {
  const g = groupAt(parent, x, y, z);
  put(g, cylinder, mats.paleStone, 0, .17, 0, 1.0, .34, 1.0);
  put(g, cylinder, mats.white, 0, 1.85, 0, .60, 3.5, .60);
  put(g, cylinder, mats.roof, 0, 2.45, 0, .615, .55, .615);
  put(g, cylinder, mats.dark, 0, 3.70, 0, .89, .14, .89);
  put(g, cylinder, mats.window, 0, 4.10, 0, .42, .7, .42);
  put(g, cone, mats.teal, 0, 4.62, 0, .88, .61, .88);
  for (let i = 0; i < 8; i++) {
    const a = i * TAU / 8;
    put(g, cylinder, mats.dark, Math.cos(a) * .75, 4.0, Math.sin(a) * .75, .035, .6, .035);
  }
  put(g, box, mats.bark, 0, .6, .61, .34, 1.0, .06);
}

function windmill(staticParent, animatedParent, island, x, z) {
  const y = surface(island, x, z);
  const g = groupAt(staticParent, x, y, z, -.35);
  put(g, cylinder, mats.plaster, 0, 1.7, 0, .9, 3.4, .9);
  put(g, cone, mats.roof, 0, 3.72, 0, 1.2, 1.0, 1.2);
  put(g, box, mats.bark, 0, .53, .88, .42, 1.0, .06);
  put(g, box, mats.window, .38, 2.1, .84, .28, .36, .06);
  const mast = groupAt(animatedParent, island.x + x, y + 3.05, island.z + z, -.35);
  const rotor = groupAt(mast, 0, 0, 1.02);
  for (let i = 0; i < 4; i++) {
    const arm = new T.Group();
    arm.rotation.z = i * Math.PI / 2;
    rotor.add(arm);
    put(arm, box, mats.timber, 0, 1.1, 0, .10, 2.35, .10);
    put(arm, box, mats.canvas, .28, 1.42, .03, .55, 1.58, .045);
    for (let n = 0; n < 4; n++) put(arm, box, mats.timber, .27, .76 + n * .40, .07, .64, .035, .04);
  }
  put(rotor, cylinder, mats.timber, 0, 0, 0, .17, .3, .17).rotation.x = Math.PI / 2;
  return rotor;
}

function jetty(parent, island, obstacles) {
  const angle = Math.PI / 2;
  const coast = coastlineRadius(island, angle);
  const g = groupAt(parent, 0, .38, coast - .7);
  for (let i = 0; i < 10; i++) put(g, box, mats.deck, 0, 0, i * .32, 1.85, .14, .29);
  for (const x of [-.72, .72]) {
    put(g, box, mats.timber, x, -.18, 1.45, .15, .2, 3.3);
    for (const z of [.08, 1.5, 2.95]) put(g, cylinder, mats.bark, x, -.28, z, .13, 1.7, .13);
  }
  put(g, box, mats.timber, -.56, .28, .5, .42, .52, .45, .12);
  put(g, cylinder, mats.bark, .51, .28, 1.3, .25, .48, .25);
  // Two overlapping circles protect the pier while keeping channels open.
  obstacles.push({ x: island.x, z: island.z + coast + .3, r: 1.03 });
  obstacles.push({ x: island.x, z: island.z + coast + 1.78, r: 1.03 });
}

function batchStatic(source, destination) {
  source.updateMatrixWorld(true);
  const batches = new Map();
  source.traverse(object => {
    if (!object.isMesh) return;
    const key = object.geometry.uuid + ':' + object.material.uuid;
    if (!batches.has(key)) batches.set(key, { geometry: object.geometry, material: object.material, matrices: [] });
    batches.get(key).matrices.push(object.matrixWorld.clone());
  });
  for (const { geometry, material, matrices } of batches.values()) {
    const instance = new T.InstancedMesh(geometry, material, matrices.length);
    for (let i = 0; i < matrices.length; i++) instance.setMatrixAt(i, matrices[i]);
    instance.instanceMatrix.needsUpdate = true;
    instance.castShadow = true;
    instance.receiveShadow = true;
    instance.computeBoundingSphere();
    destination.add(instance);
  }
}

function waterfall(staticParent, animatedParent, island) {
  const x = -island.r * .15, z = island.r * .43;
  const y = surface(island, x, z);
  put(staticParent, stone, mats.stone, x, y + .62, z, 1.5, 1.9, 1.0, -.2);
  put(staticParent, stone, mats.paleStone, x - 1.0, y + .20, z + .10, .7, 1.15, .7, .5);
  const flow = new T.ShaderMaterial({
    transparent: true, depthWrite: false, side: T.DoubleSide,
    uniforms: { time: { value: 0 } },
    vertexShader: `varying vec2 vUv; void main(){vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}`,
    fragmentShader: `varying vec2 vUv; uniform float time;
      void main(){float bands=sin(vUv.x*52.0+sin(vUv.y*16.0+time*4.0))*0.5+0.5;
      float rush=sin(vUv.y*42.0+time*11.0+vUv.x*4.0)*0.5+0.5;
      float edge=smoothstep(0.0,0.12,vUv.x)*smoothstep(0.0,0.12,1.0-vUv.x);
      gl_FragColor=vec4(mix(vec3(.27,.65,.64),vec3(.85,.96,.85),bands*.65+rush*.16),edge*.86);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      }`,
  });
  const sheet = new T.Mesh(new T.PlaneGeometry(.96, 2.05), flow);
  sheet.position.set(island.x + x, y + .67, island.z + z + .87);
  animatedParent.add(sheet);
  const pool = new T.Mesh(new T.CircleGeometry(.85, 20), new T.MeshBasicMaterial({ color: 0x7fc4af, transparent: true, opacity: .7, depthWrite: false }));
  pool.rotation.x = -Math.PI / 2;
  pool.position.set(island.x + x, y - .34, island.z + z + 1.0);
  animatedParent.add(pool);
  return { sheet, pool, flow };
}

export function createWorld(scene) {
  const staticSource = new T.Group();
  const root = new T.Group();
  root.name = 'Archipelago';
  scene.add(root);
  const obstacles = [], rotors = [];
  let falls = null;
  const terrainMaterial = new T.MeshStandardMaterial({ vertexColors: true, roughness: .95, flatShading: true });

  for (const island of ISLANDS) {
    const rand = seeded(island.seed);
    const g = groupAt(staticSource, island.x, 0, island.z);
    const terrainMesh = new T.Mesh(terrain(island), terrainMaterial);
    terrainMesh.position.set(island.x, 0, island.z);
    terrainMesh.receiveShadow = true;
    terrainMesh.castShadow = true;
    root.add(terrainMesh);

    const settlement = [0, 3, 5].includes(island.seed);
    const treeCount = settlement ? 9 : 15;
    for (let i = 0; i < treeCount; i++) {
      const a = rand() * TAU, r = island.r * (.3 + rand() * .39);
      const x = Math.cos(a) * r, z = Math.sin(a) * r;
      // Leave space for houses near the southern side of settlement islands.
      if (settlement && z > -.2 && Math.abs(x) < island.r * .55) continue;
      if (island.seed === 1 && Math.hypot(x, z) < 3) continue;
      tree(g, x, surface(island, x, z), z, .68 + rand() * .56, rand() * TAU, i % 3 === 0);
    }
    for (let i = 0; i < 10; i++) {
      const a = rand() * TAU;
      const rr = coastlineRadius(island, a) * (.77 + rand() * .13);
      const x = Math.cos(a) * rr, z = Math.sin(a) * rr;
      put(g, stone, i % 3 ? mats.stone : mats.paleStone, x, surface(island, x, z) + .12, z,
        .45 + rand() * .7, .35 + rand() * .65, .4 + rand() * .65, rand() * TAU);
    }
    if (settlement) {
      cottage(g, -island.r * .28, surface(island, -island.r * .28, 1), 1, .1, mats.roof, .82);
      cottage(g, island.r * .25, surface(island, island.r * .25, 1.3), 1.3, -.35, mats.teal, .73);
      const path = put(g, box, mats.deck, 0, surface(island, 0, island.r * .45) + .04, island.r * .45, .7, .09, island.r * .45);
      path.rotation.x = .28;
      jetty(g, island, obstacles);
    }
    if (island.seed === 1) rotors.push(windmill(g, root, island, -.8, -.3));
    if (island.seed === 3 || island.seed === 6) lighthouse(g, -.2, surface(island, -.2, -.8), -.8);
    if (island.seed === 4) falls = waterfall(g, root, island);
    if (island.seed === 2 || island.seed === 7) {
      for (let i = 0; i < 3; i++) put(g, stone, mats.stone, -1.2 + i * 1.1, surface(island, 0, -1.0) + .3, -1.0,
        1.1 + rand() * .3, 1.45 + rand() * .9, 1.2, rand() * TAU);
    }
  }
  batchStatic(staticSource, root);

  // Four gull silhouettes share one dynamic line buffer.
  const birdPositions = new Float32Array(4 * 4 * 3);
  const birdGeometry = new T.BufferGeometry();
  birdGeometry.setAttribute('position', new T.BufferAttribute(birdPositions, 3));
  const birds = new T.LineSegments(birdGeometry, new T.LineBasicMaterial({ color: 0xf6e8cd }));
  birds.frustumCulled = false;
  root.add(birds);
  let quality = 'medium';

  return {
    obstacles,
    update(dt, time) {
      for (const rotor of rotors) rotor.rotation.z = -time * .38;
      if (falls) falls.flow.uniforms.time.value = time;
      if (quality === 'low') return;
      for (let i = 0; i < 4; i++) {
        const a = time * .13 + i * 1.67;
        const x = Math.cos(a) * 17 + 10, z = Math.sin(a) * 12 - 15;
        const y = 8.5 + Math.sin(time * .4 + i) * 1.3;
        const flap = Math.sin(time * 4.4 + i) * .24;
        const bx = Math.sin(a) * .62, bz = -Math.cos(a) * .62;
        birdPositions.set([x - bx, y + flap, z - bz, x, y, z, x, y, z, x + bx, y + flap, z + bz], i * 12);
      }
      birdGeometry.attributes.position.needsUpdate = true;
    },
    setQuality(level) {
      quality = level;
      birds.visible = level !== 'low';
      if (falls) { falls.sheet.visible = true; falls.pool.visible = level !== 'low'; }
    },
  };
}
