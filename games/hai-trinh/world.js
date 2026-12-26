import * as T from '../../shared/three.js';
import { ISLANDS, WORLD_LIMIT, coastlineRadius } from './config.js?v=0.7.0';

// Every island uses the same coastline as the water shader and navigation code.
// Small props are collected into instanced batches, instead of hundreds of draws.
const TAU = Math.PI * 2;
const box = new T.BoxGeometry(1, 1, 1);
const cylinder = new T.CylinderGeometry(1, 1, 1, 8);
const cone = new T.ConeGeometry(1, 1, 8);
const stone = new T.IcosahedronGeometry(1, 0);
const leaf = new T.IcosahedronGeometry(1, 1);
function irregularGeometry(detail,amount){
  const g=new T.IcosahedronGeometry(1,detail),p=g.attributes.position;
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
    const k=1+amount*(.63*Math.sin(x*9+y*7-z*5)+.37*Math.cos(x*13-z*11+y*3));
    p.setXYZ(i,x*k,y*k,z*k);
  }
  g.computeVertexNormals();return g;
}
const rockShape=irregularGeometry(1,.19),treeCrown=irregularGeometry(1,.13);
const trunkShape=new T.CylinderGeometry(.66,1,1,8);
const cliffShape=irregularGeometry(1,.26);
const shrubShape=irregularGeometry(1,.20);
const roundedCrown=irregularGeometry(2,.11);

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
  roofDark: material(0x834c38), roofOchre: material(0xb78a53),
  leafGold: material(0x91a359), leafDark: material(0x34593d),
  mortar: material(0xb9ac94), clay:material(0x9e7052),
  slate:material(0x65736d), limestone:material(0xa6a18b), ivy:material(0x54724a),
  creamWall:material(0xe4ddc4), ochreWall:material(0xc9a676), blueWall:material(0x90a7a0),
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
  const hill = [2.4,4.1,3.1,2.2,2.8,1.65,3.8,3.1][island.seed%8]*(island.seed>=8?Math.min(1.7,island.r/8):1);
  const rise = T.MathUtils.smoothstep(1 - q, 0, .66);
  const form=Math.sin(angle*2+island.seed*1.7)*.34+Math.cos(angle*5-island.seed)*.18;
  // Vary inland slopes without moving the coastline or the central plateau.
  const envelope=Math.sin(Math.PI*q)*T.MathUtils.smoothstep(1-q,0,.24);
  const ridge=.24*Math.sin(x*.48+z*.31+island.seed)*Math.cos(z*.39-x*.21);
  const relief=.11*Math.sin(x*1.14-z*.63+island.seed*.7);
  const shoulder=.17*Math.cos(angle*3+island.seed*.8);
  // Three distinct inland profiles; the coast and collision footprint remain
  // unchanged. Harbour islands retain gentle terrain around their buildings.
  const harbor=[0,3,5,9,13,16,19].includes(island.seed);
  const rocky=[1,4,6,10,12,14,18].includes(island.seed);
  const axis=angle-island.seed*1.17;
  const spine=Math.pow(.5+.5*Math.cos(axis*2+.45*Math.sin(axis*3)),2);
  const terraces=Math.sin((1-q)*12+Math.cos(axis)*1.6)*.5+.5;
  const shape=rocky?1.12*spine+.25*terraces:harbor?.19*Math.cos(axis*2):.46*Math.cos(axis*2)+.18*Math.sin(axis*5);
  const inland=Math.sin(Math.PI*q)*T.MathUtils.smoothstep(1-q,.12,.43);
  const height=.11+rise*hill+form*rise*q*2.1+envelope*(ridge+relief+shoulder)*Math.min(1.4,island.r/8)+inland*shape*(rocky?1.6:1);
  return Math.max(.065,height);
}

function terrain(island, ultra=false) {
  const segments=ultra?144:84;
  const rings=ultra?[1.035,1,.982,.965,.945,.925,.900,.875,.84,.80,.755,.71,.655,.60,.54,.48,.415,.35,.28,.21,.155,.10,.05]:[1.035,1,.980,.950,.925,.875,.80,.71,.60,.48,.35,.21,.10];
  const positions=[],colors=[],indices=[],uv=[];
  const shore=new T.Color(0xe3c99b),wetSand=new T.Color(0xb9ac85);
  const exposed=new T.Color(0x85877a),dryGrass=new T.Color(0xa6a06b);
  const grass=new T.Color([0x78944e,0x617c44,0x77985a,0x8c9c56,0x527b50,0x91a363,0x658153,0x6f934d][island.seed%8]),hill=new T.Color(0x526d42);
  for (let ring = 0; ring < rings.length; ring++) {
    for (let i = 0; i < segments; i++) {
      const a = i * TAU / segments;
      const r = coastlineRadius(island, a) * rings[ring];
      const x = Math.cos(a) * r, z = Math.sin(a) * r;
      const y = ring === 0 ? -.38 : ring === 1 ? .06 : surface(island, x, z);
      positions.push(x,y,z);uv.push(x*.30,z*.30);
      const patch=.5+.5*Math.sin(x*.54+Math.cos(z*.43+island.seed)*1.7);
      const patch2=.5+.5*Math.cos(x*.94-z*.72+Math.sin(z*.39)*1.8);
      const q=rings[ring],inland=T.MathUtils.smoothstep(1-q,.045,.24);
      const hx=surface(island,x+.20,z)-surface(island,x-.20,z),hz=surface(island,x,z+.20)-surface(island,x,z-.20);
      const slope=Math.hypot(hx,hz)/.4;
      const cliff=T.MathUtils.smoothstep(slope,.39,.90)*T.MathUtils.smoothstep(1-q,.10,.26)*(.37+.54*patch2);
      const vegetation=grass.clone().lerp(hill,patch*.46).lerp(dryGrass,patch2*patch2*.25).lerp(exposed,cliff);
      const c=ring===0?wetSand.clone():q>=.980?shore.clone():shore.clone().lerp(vegetation,inland);
      c.multiplyScalar(.91+.12*patch+.055*patch2);
      colors.push(c.r, c.g, c.b);
    }
  }
  const centerIndex = positions.length / 3;
  positions.push(0, surface(island, 0, 0), 0);
  colors.push(hill.r,hill.g,hill.b);uv.push(0,0);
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
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

// Shared curved frond mesh, instanced together with other island props.
const frondGeometry=(()=>{
  const v=[],idx=[];
  for(let i=0;i<=10;i++){const t=i/10,ww=.26*Math.sin(Math.PI*t)*(.95-.3*t);
    const y=.43*Math.sin(t*Math.PI)-.45*t*t,z=t*1.72;
    v.push(-ww,y-.06*Math.sin(t*Math.PI),z,0,y+.045,z,ww,y-.06*Math.sin(t*Math.PI),z);}
  for(let i=0;i<10;i++)for(let j=0;j<2;j++){const a=i*3+j;idx.push(a,a+3,a+1,a+1,a+3,a+4);}
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(v,3));g.setIndex(idx);g.computeVertexNormals();return g;
})();
// A single frond mesh with a narrow rachis and paired tapered leaflets.
// No alpha texture or new draw call per leaflet.
function detailedFrond(){
  const v=[],idx=[];
  const point=t=>[0,.43*Math.sin(t*Math.PI)-.45*t*t,t*1.72];
  function blade(a,b,width){
    const dx=b[0]-a[0],dz=b[2]-a[2],len=Math.hypot(dx,dz)||1;
    const nx=-dz/len*width,nz=dx/len*width,i=v.length/3;
    const mid=a.map((x,j)=>(x+b[j])*.5);
    v.push(...a,mid[0]+nx,mid[1]-.018,mid[2]+nz,...b,mid[0]-nx,mid[1]-.018,mid[2]-nz,mid[0],mid[1]+.025,mid[2]);
    idx.push(i,i+1,i+4,i+1,i+2,i+4,i+2,i+3,i+4,i+3,i,i+4);
  }
  for(let i=0;i<9;i++){
    const a=point(i/9),b=point((i+1)/9);blade(a,b,.023*(1-i/12));
    if(i===0)continue;
    const t=i/10,root=point(t),span=.28*Math.sin(Math.PI*t)*(1-.20*t);
    for(const sign of [-1,1]){
      const tip=[sign*span,root[1]-.09*Math.sin(Math.PI*t),root[2]+.20*(1-t)+.055];
      blade(root,tip,.045*(1-.35*t));
    }
  }
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(v,3));g.setIndex(idx);g.computeVertexNormals();return g;
}
const featherFrond=detailedFrond();
const palmMats=[material(0x426b3e,{side:T.DoubleSide,flatShading:false}),material(0x77964b,{side:T.DoubleSide,flatShading:false})];
function tree(parent, x, y, z, scale, angle, palm = false, rich=false) {
  const g = groupAt(parent, x, y, z, angle, scale);
  if (palm) {
    // Three tapered overlapping segments produce a curved palm trunk.
    const segments=[[.025,.42,.13,.88,-.06],[.12,1.24,.105,.87,-.15],[.29,2.05,.087,.90,-.23]];
    for(const [x,y,w,h,rz] of segments)put(g,trunkShape,mats.bark,x,y,0,w,h,w,0,rz);
    for(let i=0;i<9;i++){
      const a=i*TAU/9;
      put(g,rich?featherFrond:frondGeometry,palmMats[i%2],.39,2.48,0,.87+i%3*.12,1+i%2*.16,.90+i%3*.08,a);
    }
    for(let i=0;i<3;i++){const a=i*TAU/3;put(g,stone,mats.bark,.39+Math.cos(a)*.12,2.37,Math.sin(a)*.12,.11,.14,.11);}
  } else {
    const tall=Math.sin(angle*3.1)>.55,stem=tall?2.45:1.88;
    put(g,trunkShape,mats.bark,0,stem*.49,0,.15,stem,.15);
    for(const sign of [-1,1]){
      put(g,trunkShape,mats.bark,sign*.20,stem*.78,.05,.077,.79,.077,0,sign*-.50);
    }
    const crown=tall?1.12:1,crownGeo=rich?roundedCrown:treeCrown;
    put(g,crownGeo,mats.leafDark,-.40,stem*.87,.14,.76,.78*crown,.69,.4);
    put(g,crownGeo,mats.deepGreen,.38,stem*.91,-.21,.82,.83*crown,.74,1.3);
    put(g,crownGeo,mats.green,.12,stem+.33,.19,.82,.89*crown,.81,-.3);
    put(g,crownGeo,mats.lightGreen,-.24,stem+.58,-.16,.60,.68*crown,.59,.9);
    if(rich){put(g,treeCrown,mats.green,-.63,stem+.10,-.18,.49,.56,.45,.6);put(g,treeCrown,mats.leafGold,.44,stem+.57,.17,.46,.54,.42,1.1);}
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
  const uv=[];
  for(let i=0;i<14;i++){const a=geo.attributes.position;uv.push((a.getZ(i)+1)*.5,(a.getX(i)+1)*.5);}
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  geo.computeVertexNormals();
  return geo;
})();
function tileTexture(){
  const n=128,bytes=new Uint8Array(n*n*4),random=seeded(71);
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    const row=Math.floor(y/16),u=(x+(row%2)*8)%16,v=y%16;
    const seam=v<2||u<1?.60:.87+.09*Math.sin(u/16*Math.PI)+random()*.04;
    const k=(y*n+x)*4;bytes[k]=bytes[k+1]=bytes[k+2]=Math.round(255*seam);bytes[k+3]=255;
  }
  const t=new T.DataTexture(bytes,n,n,T.RGBAFormat);t.colorSpace=T.SRGBColorSpace;t.wrapS=t.wrapT=T.RepeatWrapping;t.magFilter=T.LinearFilter;t.minFilter=T.LinearMipmapLinearFilter;t.generateMipmaps=true;t.needsUpdate=true;return t;
}
const roofMap=tileTexture(),roofMaterials=new Map();
function roofMaterial(accent){
  if(!roofMaterials.has(accent)){const m=accent.clone();m.map=roofMap;m.flatShading=false;roofMaterials.set(accent,m);}
  return roofMaterials.get(accent);
}
function cottage(parent, x, y, z, angle, accent = mats.roof, scale = 1, style=0) {
  const g = groupAt(parent, x, y, z, angle, scale);
  put(g, box, mats.paleStone, 0, .13, 0, 2.3, .26, 1.8);
  const wall=[mats.plaster,mats.creamWall,mats.ochreWall,mats.blueWall][style%4];
  put(g,box,wall,0,1.04,0,2.1,1.7,1.6);
  put(g, roofGeometry, roofMaterial(accent), 0, 1.86, 0, 1.27, .88, 1.05);
  put(g,box,mats.roofDark,0,2.75,0,.105,.095,2.14);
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
  put(g,box,mats.deck,0,.1,1.10,.8,.15,.5);
  for(const sign of [-1,1]){
    put(g,box,mats.timber,sign*.91,1.75,0,.13,.14,1.7);
    put(g,box,mats.bark,sign*1.06,1.06,-.22,.06,1.54,.12);
    put(g,box,mats.window,sign*1.07,1.17,.23,.04,.42,.45);
  }
  for(const z of [-.78,.78])put(g,box,mats.timber,0,1.72,z,2.19,.12,.12);
  // Window shutters, crossbars, timber-framed walls and an entry canopy.
  for(const sign of [-1,1]){
    const x=sign*.65;
    for(const dx of [-.26,.26])put(g,box,mats.teal,x+dx,1.12,.873,.115,.50,.045);
    put(g,box,mats.timber,x,1.12,.887,.40,.035,.035);
    put(g,box,mats.dark,sign*1.06,1.50,0,.08,.08,1.58);
    put(g,box,mats.mortar,sign*.93,.25,.83,.25,.19,.07);
    put(g,box,mats.timber,sign*.43,.77,1.31,.055,1.35,.055);
    put(g,box,mats.timber,sign*.43,.12,1.27,.065,.18,.065);
  }
  const canopy=put(g,box,roofMaterial(accent),0,1.45,1.10,1.02,.08,.68);
  canopy.rotation.x=.22;
  put(g,box,mats.paleStone,0,.035,1.38,.9,.09,.28);
  put(g,box,mats.window,.15,.65,.885,.05,.06,.035);
  put(g,box,mats.timber,0,1.76,.84,.09,.35,.075);
  if(style%2===1){for(const sign of [-1,1])put(g,box,mats.timber,sign*.46,1.48,.85,.065,.69,.07,0,sign*.64);}
}

// A distinct two-storey merchant house, with stone lower floor, projecting
// balcony and timber upper storey. Fits the same reserved circular footprint.
function merchantHouse(parent,x,y,z,angle,scale){
  const g=groupAt(parent,x,y,z,angle,scale);
  put(g,box,mats.paleStone,0,.13,0,2.3,.26,1.8);
  put(g,box,mats.limestone,0,.92,0,2.10,1.42,1.60);
  put(g,box,mats.creamWall,0,2.26,0,2.20,1.26,1.66);
  put(g,box,mats.timber,0,1.63,0,2.28,.13,1.73);
  put(g,roofGeometry,roofMaterial(mats.roof),0,2.88,0,1.28,.84,1.03);
  put(g,box,mats.roofDark,0,3.73,0,.10,.10,2.13);
  put(g,box,mats.bark,0,.75,.82,.62,1.22,.07);
  put(g,box,mats.deck,0,1.72,1.08,1.88,.12,.58);
  for(const x of [-.85,-.42,0,.42,.85])put(g,box,mats.timber,x,1.96,1.34,.055,.43,.055);
  put(g,box,mats.timber,0,2.20,1.34,1.80,.075,.075);
  for(const sign of [-1,1]){
    put(g,box,mats.dark,sign*.94,2.26,.85,.095,1.26,.08);
    put(g,box,mats.timber,sign*.56,2.27,.85,.46,.67,.06);
    put(g,box,mats.window,sign*.56,2.27,.89,.34,.52,.035);
    put(g,box,mats.teal,sign*.82,2.27,.91,.12,.58,.04);
    put(g,box,mats.window,sign*.72,.95,.83,.31,.42,.04);
    put(g,box,mats.timber,sign*.68,1.43,1.20,.08,.56,.08,0,sign*.24);
  }
  for(const z of [-.79,.79])put(g,box,mats.timber,0,2.84,z,2.24,.11,.08);
  put(g,box,mats.limestone,.66,3.30,-.45,.31,.83,.32);
  put(g,box,mats.dark,.66,3.74,-.45,.40,.10,.39);
}
// Larger buildings reuse the same cottage style, scaled to the village.
function warehouse(parent,x,y,z,angle){
  const g=groupAt(parent,x,y,z,angle,.85);
  put(g,box,mats.paleStone,0,.17,0,2.85,.34,1.88);
  put(g,box,mats.timber,0,1.05,0,2.68,1.7,1.72);
  put(g,roofGeometry,roofMaterial(mats.roofOchre),0,1.91,0,1.55,.70,1.10);
  put(g,box,mats.dark,0,.83,.88,1.12,1.28,.07);
  for(const x of [-.48,-.24,0,.24,.48])put(g,box,mats.deck,x,.83,.93,.035,1.25,.04);
  for(const x of [-1.23,1.23])put(g,box,mats.bark,x,1.06,.90,.09,1.65,.11);
  for(const x of [-.91,.91])put(g,box,mats.window,x,1.35,.90,.32,.28,.045);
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

// The stream follows the island slope, spilling over a raised rocky lip.
const FALL_SEEDS=[4,10,14];
function fallAxis(island){return island.seed===4?1.91:island.seed===10?1.13:2.28;}
function fallClear(island,x,z,pad=0){
  if(!FALL_SEEDS.includes(island.seed))return true;
  const a=fallAxis(island),u=x*Math.cos(a)+z*Math.sin(a),v=-x*Math.sin(a)+z*Math.cos(a),r=coastlineRadius(island,a);
  return !(u>r*.22-pad&&u<r*.86+pad&&Math.abs(v)<1.02+pad);
}
function waterfall(staticParent,animatedParent,island){
  const a=fallAxis(island),cs=Math.cos(a),sn=Math.sin(a),r=coastlineRadius(island,a);
  const v=[],uv=[],idx=[],rows=20,cols=6,clock={value:0};
  const center=t=>{const along=r*(.34+.42*t),bend=.19*Math.sin(t*Math.PI*1.3);return {x:cs*along-sn*bend,z:sn*along+cs*bend};};
  const first=center(0);
  // Rock supports on either side leave the flowing channel unobstructed.
  for(const sign of [-1,1])for(let i=0;i<3;i++){
    const p=center(.07+i*.22),x=p.x-sn*sign*.64,z=p.z+cs*sign*.64,y=surface(island,x,z);
    put(staticParent,cliffShape,i%2?mats.slate:mats.stone,x,y+.33,z,.56,.63+.18*(2-i),.65,a);
  }
  for(let i=0;i<=rows;i++){
    const t=i/rows,p=center(t),width=.38+.25*t+.06*Math.sin(t*7);
    for(let j=0;j<=cols;j++){
      const side=j/cols*2-1,x=p.x-sn*side*width,z=p.z+cs*side*width;
      const lip=1.12*(1-T.MathUtils.smoothstep(t,.12,.62));
      const y=surface(island,x,z)+.085+lip+.035*Math.cos(side*Math.PI);
      v.push(x,y,z);uv.push(j/cols,1-t);
    }
    if(i<rows)for(let j=0;j<cols;j++){const k=i*(cols+1)+j,b=k+1,c=k+cols+1,e=c+1;idx.push(k,b,c,b,e,c);}
  }
  const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(v,3));geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));geo.setIndex(idx);geo.computeVertexNormals();
  const flow=new T.ShaderMaterial({transparent:true,depthWrite:false,side:T.DoubleSide,uniforms:{time:clock},
    vertexShader:`varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec2 vUv;uniform float time;
      void main(){
        float x=vUv.x,y=vUv.y;
        float edge=smoothstep(0.,.15,x)*smoothstep(0.,.15,1.-x);
        float a=sin(x*42.+sin(y*11.+time*2.1)*1.3);
        float b=sin(x*77.+sin(y*25.+time*4.)*.7);
        float rush=sin(y*41.+time*10.+x*7.)*.5+.5;
        float streak=smoothstep(.22,.86,a*.34+b*.22+.44)*(.55+.45*rush);
        float splash=1.-smoothstep(.0,.20,y);
        vec3 color=mix(vec3(.20,.49,.48),vec3(.85,.96,.91),clamp(.24+streak*.67+splash*.22,0.,1.));
        gl_FragColor=vec4(color,edge*(.66+.23*streak));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`});
  const sheet=new T.Mesh(geo,flow);sheet.position.set(island.x,0,island.z);sheet.renderOrder=1;animatedParent.add(sheet);
  const p=center(1),poolGeo=new T.CircleGeometry(1,32,1).rotateX(-Math.PI/2),pos=poolGeo.attributes.position;
  for(let i=0;i<pos.count;i++){
    const x=p.x+pos.getX(i)*.97,z=p.z+pos.getZ(i)*.78;
    pos.setXYZ(i,x,surface(island,x,z)+.095,z);
  }
  pos.needsUpdate=true;poolGeo.computeBoundingSphere();
  const poolMaterial=new T.ShaderMaterial({transparent:true,depthWrite:false,side:T.DoubleSide,uniforms:{time:clock},
    vertexShader:`varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec2 vUv;uniform float time;void main(){
      vec2 p=vUv*2.-1.;float r=length(p);
      float rings=pow(.5+.5*sin(r*28.-time*6.+sin(atan(p.y,p.x)*5.)*.35),4.);
      float foam=(1.-smoothstep(.08,.70,r))*(.36+.28*sin(p.x*24.+time*3.)*sin(p.y*18.-time*4.));
      vec3 c=mix(vec3(.20,.53,.49),vec3(.88,.96,.92),clamp(foam+rings*.24,0.,1.));
      gl_FragColor=vec4(c,(1.-smoothstep(.60,1.,r))*.75);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`});
  const pool=new T.Mesh(poolGeo,poolMaterial);pool.position.set(island.x,0,island.z);pool.renderOrder=2;animatedParent.add(pool);
  return {sheet,pool,clock};
}

// Small deterministic detail map shared by all island meshes.
function terrainTexture(){
  const size=128,bytes=new Uint8Array(size*size*4),rand=seeded(912);
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const i=(y*size+x)*4,shade=Math.round(216+17*rand()+9*Math.sin(x*Math.PI/16+Math.sin(y*Math.PI/32)*1.7)*Math.cos(y*Math.PI/8)+5*Math.cos((x+y)*Math.PI/16));
    bytes[i]=bytes[i+1]=bytes[i+2]=shade;bytes[i+3]=255;
  }
  const t=new T.DataTexture(bytes,size,size,T.RGBAFormat);
  t.wrapS=t.wrapT=T.RepeatWrapping;t.magFilter=T.LinearFilter;t.minFilter=T.LinearMipmapLinearFilter;
  t.generateMipmaps=true;t.colorSpace=T.SRGBColorSpace;t.needsUpdate=true;return t;
}
function villageLayout(island,settlement){
  if(!settlement)return [];
  const r=island.r,out=[];
  const candidates=[
    {x:-r*.28,z:1,angle:.1,accent:mats.roof,scale:.82},
    {x:r*.25,z:1.3,angle:-.35,accent:mats.teal,scale:.73},
    {x:-r*.44,z:-r*.18,angle:.9,accent:mats.roof,scale:.62},
    {x:r*.45,z:-r*.19,angle:-.8,accent:mats.roofOchre,scale:.66},
    {x:-r*.35,z:r*.41,angle:.05,kind:'warehouse',scale:.85},
    {x:r*.34,z:r*.41,angle:.15,accent:mats.roof,scale:.65},
  ];
  for(const b of candidates){
    const radius=b.kind==='warehouse'?1.55:1.56*b.scale;
    if(out.some(a=>Math.hypot(a.x-b.x,a.z-b.z)<a.radius+radius+.30))continue;
    if(Math.hypot(b.x,b.z)+radius>coastlineRadius(island,Math.atan2(b.z,b.x))*.89)continue;
    if([9,16].includes(island.seed)&&Math.hypot(b.x+.8,b.z+.3)<radius+1.30)continue;
    if(island.seed===3&&Math.hypot(b.x+.2,b.z+.8)<radius+1.05)continue;
    out.push({...b,radius,style:(island.seed+out.length)%4,kind:b.kind||(r>=9&&out.length===0?'merchant':'cottage')});
  }
  return out;
}
export function createWorld(scene) {
  const staticSource = new T.Group();
  const root = new T.Group();
  root.name = 'Archipelago';
  scene.add(root);
  const obstacles = [], rotors = [];
  const detailSource=new T.Group(),details=new T.Group();root.add(details);
  const forestRecords=[],forestRoot=new T.Group();root.add(forestRoot);
  let forestRich=null;
  const falls=[];
  const terrainMeshes=[];let ultraDetails=null,ultraTerrain=null;
  const terrainMaterial=new T.MeshStandardMaterial({vertexColors:true,roughness:.96,map:terrainTexture(),flatShading:false});

  for (const island of ISLANDS) {
    const rand = seeded(island.seed);
    const g = groupAt(staticSource, island.x, 0, island.z);
    const terrainMesh = new T.Mesh(terrain(island), terrainMaterial);
    terrainMesh.position.set(island.x, 0, island.z);
    terrainMesh.receiveShadow = true;
    terrainMesh.castShadow = true;
    root.add(terrainMesh);terrainMeshes.push(terrainMesh);

    const settlement = [0,3,5,9,13,16,19].includes(island.seed);
    const treeCount=settlement?20:30;
    const buildings=villageLayout(island,settlement);
    const clearLand=(x,z,pad=0)=>fallClear(island,x,z,pad)&&buildings.every(b=>Math.hypot(x-b.x,z-b.z)>b.radius+pad)&&(!settlement||z<.2||Math.abs(x)>.72+pad);
    const forest=groupAt(forestRoot,island.x,0,island.z),treePositions=[];
    for (let i = 0; i < treeCount*3 && treePositions.length<treeCount; i++) {
      const grove=(i%3)*TAU/3+island.seed*.97;
      const a=i%5===0?rand()*TAU:grove+(rand()-.5)*1.42, r = coastlineRadius(island,a) * (.22 + rand() * .53);
      const x = Math.cos(a) * r, z = Math.sin(a) * r;
      // Leave space for houses near the southern side of settlement islands.
      if(!clearLand(x,z,.85))continue;
      if ([1,9,16].includes(island.seed)&&Math.hypot(x+.8,z+.3)<2.6)continue;
      if ([3,6,11,15,18].includes(island.seed)&&Math.hypot(x+.2,z+.8)<1.9)continue;
      const scale=.60+rand()*.80,angle=rand()*TAU,palm=i%4===0||r>island.r*.65;
      if(treePositions.some(t=>Math.hypot(x-t.x,z-t.z)<.60*(scale+t.scale)))continue;
      treePositions.push({x,z,scale,angle,palm,y:surface(island,x,z)});
    }
    forestRecords.push({island,trees:treePositions});
    for(const t of treePositions)tree(forest,t.x,t.y,t.z,t.scale,t.angle,t.palm);
    for (let i = 0; i < 10; i++) {
      const a = rand() * TAU;
      const rr = coastlineRadius(island, a) * (.77 + rand() * .13);
      const x = Math.cos(a) * rr, z = Math.sin(a) * rr;
      if(!clearLand(x,z,.45))continue;
      put(g, rockShape, i % 3 ? mats.stone : mats.paleStone, x, surface(island, x, z) + .12, z,
        .45 + rand() * .7, .35 + rand() * .65, .4 + rand() * .65, rand() * TAU);
    }
    for(let i=0;i<17;i++){
      const a=rand()*TAU,rr=coastlineRadius(island,a)*(.58+rand()*.22);
      const x=Math.cos(a)*rr,z=Math.sin(a)*rr;
      if(!clearLand(x,z,.30))continue;
      put(g,leaf,i%2?mats.deepGreen:mats.lightGreen,x,surface(island,x,z)+.13,z,.25+rand()*.25,.24+rand()*.32,.25+rand()*.22,rand()*TAU);
    }
    if([1,4,6].includes(island.seed))for(let i=0;i<5;i++){
      const a=-1.65+i*.28+island.seed*.38,rr=island.r*.56,x=Math.cos(a)*rr,z=Math.sin(a)*rr;
      put(g,stone,i%2?mats.stone:mats.paleStone,x,surface(island,x,z)+.33,z,.8+rand()*.65,1.05+rand()*1.1,.72+rand()*.55,rand()*TAU);
    }
    // Layered inland rock outcrops; keep their entire footprint inside shore.
    if(!settlement||island.r>=10){
      const a=(island.seed*1.77+2.2)%TAU,rr=coastlineRadius(island,a)*.57;
      const cx=Math.cos(a)*rr,cz=Math.sin(a)*rr;
      if(clearLand(cx,cz,2.0)&&!treePositions.some(t=>Math.hypot(cx-t.x,cz-t.z)<1.9)&&!([1,9,16].includes(island.seed)&&Math.hypot(cx+.8,cz+.3)<3.2)&&!([3,6,11,15,18].includes(island.seed)&&Math.hypot(cx+.2,cz+.8)<2.8)){
        for(let k=0;k<4;k++){
          const x=cx+Math.cos(a+Math.PI/2)*(k-1.5)*.69,z=cz+Math.sin(a+Math.PI/2)*(k-1.5)*.69;
          if(!clearLand(x,z,1.3)||Math.hypot(x,z)+1.2>coastlineRadius(island,Math.atan2(z,x))*.94)continue;
          const y=surface(island,x,z),h=.9+rand()*1.25;
          put(g,cliffShape,mats.slate,x,y+h*.32,z,.64,h,.84,a);
          put(g,rockShape,mats.limestone,x+.20,y+h*.94,z-.15,.57,.37,.70,a+.3);
          put(g,shrubShape,mats.ivy,x-.24,y+h*.70,z+.36,.34,.28,.36,a);
        }
      }
    }
    // Coastal grasses, flowers and clustered rocks are batched by shared mesh.
    const extra=groupAt(detailSource,island.x,0,island.z);
    for(let i=0;i<32;i++){
      const a=rand()*TAU,rr=coastlineRadius(island,a)*(.72+rand()*.16),x=Math.cos(a)*rr,z=Math.sin(a)*rr;
      if(!clearLand(x,z,.25))continue;
      const y=surface(island,x,z);
      for(let j=0;j<3;j++)put(extra,cone,j===1?mats.lightGreen:mats.deepGreen,x+(j-1)*.12,y+.14,z,.055,.28+rand()*.20,.055,rand()*TAU,(j-1)*.20);
      if(i%5===0)put(extra,leaf,mats.canvas,x,y+.31,z,.10,.08,.10);
    }
    if (settlement) {
      for(const b of buildings){
        // Foundations extend down to the lowest sampled corner; the floor is
        // above the highest sampled point, not floating off the hillside.
        const samples=[surface(island,b.x,b.z)];
        for(let i=0;i<8;i++){const a=i*TAU/8+b.angle; samples.push(surface(island,b.x+Math.cos(a)*b.radius*.80,b.z+Math.sin(a)*b.radius*.80));}
        const lo=Math.min(...samples),hi=Math.max(...samples),y=hi+.02,depth=Math.max(.18,y-lo+.12);
        put(g,box,mats.limestone,b.x,y-depth*.5,b.z,b.radius*1.31,depth,b.radius*1.09,b.angle);
        if(b.kind==='warehouse')warehouse(g,b.x,y,b.z,b.angle);
        else if(b.kind==='merchant')merchantHouse(g,b.x,y,b.z,b.angle,b.scale);
        else cottage(g,b.x,y,b.z,b.angle,b.accent,b.scale,b.style);
      }
      // Follow the ground instead of a single floating rectangular road.
      for(let i=0;i<12;i++){
        const z=1.6+i*(island.r*.79-1.6)/12,x=.16*Math.sin(i*.65),dz=(island.r*.79-1.6)/12;
        const y=surface(island,x,z);
        const tile=put(g,box,mats.mortar,x,y+.07,z,.64,.075,Math.max(.22,dz+.05),.10*Math.cos(i*.65));
        tile.rotation.x=-Math.atan2(surface(island,x,z+dz*.5)-surface(island,x,z-dz*.5),dz);
      }
      if(island.r>=7){
        // Fences alongside the village approach.
        for(let i=0;i<5;i++){
          const xx=island.r*.19+i*.29,zz=island.r*.40,yy=surface(island,xx,zz);
          put(extra,box,mats.timber,xx,yy+.23,zz,.07,.46,.07);
          put(extra,box,mats.deck,xx,yy+.34,zz,.33,.06,.06);
        }
      }
      for(let i=0;i<3;i++){
        const x=-1.2-i*.57,z=island.r*.55+.18*i,y=surface(island,x,z);
        put(g,box,mats.timber,x,y+.24,z,.46,.48,.47,i*.34);put(g,box,mats.dark,x,y+.35,z,.49,.055,.49,i*.34);
      }
      for(const x of [1.24,1.82]){const z=island.r*.55,y=surface(island,x,z);put(g,cylinder,mats.bark,x,y+.3,z,.22,.6,.22);
        for(const h of [.16,.44])put(g,cylinder,mats.dark,x,y+h,z,.235,.055,.235);}
      // Harbour lamps and bollards stay inside the existing pier footprint.
      const coast=coastlineRadius(island,Math.PI/2);
      for(const sign of [-1,1]){
        const x=sign*.70,z=coast+.86;
        put(g,cylinder,mats.bark,x,.61,z,.08,.48,.08);
        put(g,box,mats.dark,x,.88,z,.14,.09,.14);
        if(sign===1){
          put(g,cylinder,mats.timber,x,1.16,coast-.28,.06,1.48,.06);
          put(g,box,mats.window,x,1.93,coast-.28,.17,.22,.17);
          put(g,box,mats.dark,x,2.07,coast-.28,.24,.065,.24);
        }
      }
      // Pier furniture and small moored fishing craft are inside the existing
      // pier clearance; no new navigation obstacle or moving boat AI.
      const boatSide=island.seed%2?1:-1,bx=boatSide*1.42,bz=coast+1.40;
      put(g,rockShape,mats.timber,bx,.08,bz,.43,.27,.87,0);
      put(g,box,mats.deck,bx,.27,bz,.53,.07,1.10);
      put(g,box,mats.timber,bx,.34,bz-.30,.58,.10,.12);
      put(g,box,mats.timber,bx,.34,bz+.32,.58,.10,.12);
      for(const side of [-1,1]){
        put(g,cylinder,mats.bark,side*.77,.78,coast+1.80,.095,.64,.095);
        put(g,box,mats.deck,side*.77,1.10,coast+1.80,.22,.07,.22);
      }
      jetty(g,island,obstacles);
    }
    if ([1,9,16].includes(island.seed)) rotors.push(windmill(g, root, island, -.8, -.3));
    if ([3,6,11,15,18].includes(island.seed)) lighthouse(g, -.2, surface(island, -.2, -.8), -.8);
    if(FALL_SEEDS.includes(island.seed))falls.push(waterfall(g,root,island));
    // Ruined stone arches, confined to unoccupied inland terrain.
    if([2,7,12,17].includes(island.seed)){
      const a=island.seed*1.37,rr=coastlineRadius(island,a)*.36,x=Math.cos(a)*rr,z=Math.sin(a)*rr;
      if(clearLand(x,z,1.15)&&!treePositions.some(t=>Math.hypot(x-t.x,z-t.z)<1.5)){
        const y=surface(island,x,z),ruin=groupAt(g,x,y,z,a);
        for(const side of [-1,1]){
          put(ruin,box,mats.limestone,side*.63,.58,0,.37,1.16,.52);
          put(ruin,box,mats.slate,side*.63,.09,0,.53,.18,.66);
          put(ruin,box,mats.paleStone,side*.63,1.20,0,.49,.20,.63);
        }
        put(ruin,box,mats.limestone,0,1.40,0,1.70,.31,.50);
        put(ruin,rockShape,mats.ivy,-.60,.95,.27,.25,.50,.23);
      }
    }
    if (island.seed === 2 || island.seed === 7) {
      for (let i = 0; i < 3; i++) put(g, stone, mats.stone, -1.2 + i * 1.1, surface(island, 0, -1.0) + .3, -1.0,
        1.1 + rand() * .3, 1.45 + rand() * .9, 1.2, rand() * TAU);
    }
  }
  // Separate nearby island clusters for frustum culling. Keep one shared
  // instance batch per geometry/material in each group of adjacent islands.
  function batchRegions(source,destination,shadows){
    const regions=new Map();
    for(const islandGroup of source.children.slice()){
      const x=islandGroup.position.x,z=islandGroup.position.z,key=Math.floor((x+120)/64)+':'+Math.floor((z+120)/64);
      if(!regions.has(key))regions.set(key,new T.Group());
      regions.get(key).add(islandGroup);
    }
    for(const group of regions.values()){
      const region=new T.Group();destination.add(region);batchStatic(group,region);
      if(!shadows)region.traverse(o=>{if(o.isMesh)o.castShadow=false;});
    }
  }
  batchRegions(staticSource,root,true);
  batchRegions(detailSource,details,false);
  const forestBase=new T.Group();root.add(forestBase);
  batchRegions(forestRoot,forestBase,true);root.remove(forestRoot);
  function prepareRichForest(){
    if(forestRich)return;
    const source=new T.Group();forestRich=new T.Group();root.add(forestRich);
    for(const {island,trees} of forestRecords){
      const group=groupAt(source,island.x,0,island.z);
      for(const t of trees)tree(group,t.x,t.y,t.z,t.scale,t.angle,t.palm,true);
    }
    batchRegions(source,forestRich,true);
  }
  // Decorative distant islets are outside the playable boundary.
  const distant=new T.Group();root.add(distant);
  const farMat=new T.MeshStandardMaterial({color:0x71928b,roughness:1,flatShading:false});
  for(let i=0;i<9;i++){
    const a=i*TAU/9+.24,dist=(WORLD_LIMIT+24)/Math.max(Math.abs(Math.cos(a)),Math.abs(Math.sin(a)))+(i%3)*8;
    const m=new T.Mesh(terrain({x:0,z:0,r:9+(i%4)*2,seed:i%8}),farMat);
    m.position.set(Math.cos(a)*dist,-.2,Math.sin(a)*dist);m.scale.y=1.6;distant.add(m);
  }

  // Two flocks of gulls share one dynamic line buffer.
  const birdPositions = new Float32Array(12 * 4 * 3);
  const birdGeometry = new T.BufferGeometry();
  birdGeometry.setAttribute('position', new T.BufferAttribute(birdPositions, 3));
  const birds = new T.LineSegments(birdGeometry, new T.LineBasicMaterial({ color: 0xf6e8cd }));
  birds.frustumCulled = false;
  root.add(birds);
  let quality = 'medium';
  function prepareUltra(){
    if(ultraDetails)return;
    ultraTerrain=ISLANDS.map(i=>terrain(i,true));
    const source=new T.Group();ultraDetails=new T.Group();ultraDetails.name='Ultra coastal detail';root.add(ultraDetails);
    const smoothRock=new T.IcosahedronGeometry(1,1),crown=new T.IcosahedronGeometry(1,2);
    const stoneMat=material(0x74796d,{flatShading:false}),plantMat=material(0x557c45,{flatShading:false}),plantLight=material(0x749450,{flatShading:false});
    for(const island of ISLANDS){
      const random=seeded(island.seed+710),g=groupAt(source,island.x,0,island.z),settlement=[0,3,5,9,13,16,19].includes(island.seed);
      const buildings=villageLayout(island,settlement),clear=(x,z,pad)=>fallClear(island,x,z,pad)&&buildings.every(b=>Math.hypot(x-b.x,z-b.z)>b.radius+pad)&&(!settlement||z<.2||Math.abs(x)>.72+pad);
      for(let i=0;i<30;i++){
        const a=random()*TAU,r=coastlineRadius(island,a)*(.39+random()*.44),x=Math.cos(a)*r,z=Math.sin(a)*r;
        if(!clear(x,z,.40))continue;
        if(island.seed===1&&Math.hypot(x,z)<3.2)continue;
        const y=surface(island,x,z),scale=.22+random()*.40;
        put(g,crown,i%3?plantMat:plantLight,x,y+scale*.72,z,scale,scale*.88,scale*.86,random()*TAU);
        if(i%3===0)put(g,smoothRock,stoneMat,x+.3,y+.1,z-.3,.35+random()*.35,.27+random()*.35,.33,random()*TAU);
      }
      for(let i=0;i<24;i++){
        const a=random()*TAU,r=coastlineRadius(island,a)*(.76+random()*.18),x=Math.cos(a)*r,z=Math.sin(a)*r;
        if(!clear(x,z,.25))continue;
        const y=surface(island,x,z);
        for(let j=0;j<3;j++)put(g,cone,j%2?plantMat:plantLight,x+(j-1)*.075,y+.11,z,.035,.20+random()*.18,.035,random()*TAU,(j-1)*.24);
      }
    }
    batchRegions(source,ultraDetails,false);
    // Small plants do not need individual shadow draws in the extra layer.
    ultraDetails.traverse(o=>{if(o.isMesh)o.castShadow=false;});
  }
  const normalTerrain=terrainMeshes.map(m=>m.geometry);


  return {
    obstacles,
    setNightLight(amount){mats.window.emissiveIntensity=.22+1.65*Math.max(0,Math.min(1,amount));},
    update(dt, time) {
      for (const rotor of rotors) rotor.rotation.z = -time * .38;
      for(const fall of falls)fall.clock.value=time;
      if (quality === 'low') return;
      for (let i = 0; i < 12; i++) {
        const a = time * .13 + i * 1.17,anchor=ISLANDS[i<6?1:13];
        const x = Math.cos(a) * 17 + anchor.x, z = Math.sin(a) * 12 + anchor.z;
        const y = 8.5 + Math.sin(time * .4 + i) * 1.3;
        const flap = Math.sin(time * 4.4 + i) * .24;
        const bx = Math.sin(a) * .62, bz = -Math.cos(a) * .62;
        birdPositions.set([x - bx, y + flap, z - bz, x, y, z, x, y, z, x + bx, y + flap, z + bz], i * 12);
      }
      birdGeometry.attributes.position.needsUpdate = true;
    },
    setQuality(level) {
      quality=level;
      const rich=level==='high'||level==='ultra';
      if(rich)prepareRichForest();
      forestBase.visible=!rich;if(forestRich)forestRich.visible=rich;
      if(level==='ultra')prepareUltra();
      if(ultraDetails)ultraDetails.visible=level==='ultra';
      terrainMeshes.forEach((m,i)=>{m.geometry=level==='ultra'?ultraTerrain[i]:normalTerrain[i];});
      birds.visible = level !== 'low';
      details.visible=level!=='low';distant.visible=level!=='low';
      for(const fall of falls){fall.sheet.visible=true;fall.pool.visible=level!=='low';}
    },
  };
}
