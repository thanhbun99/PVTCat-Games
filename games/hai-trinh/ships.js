import * as T from '../../shared/three.js';

// Models share their fixed hull, rigging and deck meshes. Only sail/flag vertices
// and the visual child move; navigation always owns the ship root and heading.
const box = new T.BoxGeometry(1, 1, 1);
const cylinder = new T.CylinderGeometry(1, 1, 1, 8);
const templates = new Map();
const sailGeometry = new T.PlaneGeometry(1, 1, 16, 10);
const flagGeometry = new T.PlaneGeometry(.88, .33, 16, 3);
// Common dimensions keep yards, rigging and moving sails aligned.
const MASTS=[{z:-.65,height:5.60,width:2.55,phase:.7},{z:.96,height:5.05,width:2.35,phase:2.1}];
const MIZZEN={z:-1.71,height:3.85};

function woodTexture() {
  const width = 256, height = 256;
  const data = new Uint8Array(width * height * 4);
  let state = 971;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      state = (state * 1664525 + 1013904223) >>> 0;
      const noise = state / 4294967296;
      // Eight weathered planks, staggered joints and fine longitudinal grain.
      const board=Math.floor(y/32),row=y%32,joint=(x+board*67)%128;
      const seam=row<1?.61:row<3?.83:1;
      const endJoint=joint<2?.74:1;
      const warp=Math.sin(x*.038+board*1.7)*1.5+Math.sin(x*.09)*.3;
      const knotX=(x+board*37)%256-128,knotY=row-16;
      const knot=Math.exp(-((knotX/16)**2+(knotY/6)**2));
      const grain=(.84+.045*Math.sin(y*1.7+warp)+.027*Math.sin(y*.39+warp*2)+noise*.07-.12*knot)*(.95+.07*Math.sin(board*2.7))*endJoint;
      const p = (y * width + x) * 4;
      data[p] = Math.round(181 * grain * seam);
      data[p + 1] = Math.round(125 * grain * seam);
      data[p + 2] = Math.round(72 * grain * seam);
      data[p + 3] = 255;
    }
  }
  const texture = new T.DataTexture(data, width, height, T.RGBAFormat);
  texture.colorSpace = T.SRGBColorSpace;
  texture.wrapS = texture.wrapT = T.RepeatWrapping;
  texture.magFilter = T.LinearFilter;
  texture.minFilter = T.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}
const timberMap=woodTexture();
function clothTexture(){
  const size=256,data=new Uint8Array(size*size*4);let seed=731;
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    const hem=x<4||x>251||y<4||y>251,panel=x%64<2;
    const seam=hem?.83:panel?.89:1;
    const weave=3*Math.sin(x*Math.PI/2)*Math.cos(y*Math.PI/2);
    const age=4*Math.sin(x*.071+Math.cos(y*.039))+3*Math.cos(y*.062);
    const shade=(240+weave+age+5*(seed/4294967296))*seam;
    const p=(y*size+x)*4;data[p]=data[p+1]=data[p+2]=Math.round(shade);data[p+3]=255;
  }
  const t=new T.DataTexture(data,size,size,T.RGBAFormat);t.colorSpace=T.SRGBColorSpace;t.magFilter=T.LinearFilter;t.minFilter=T.LinearMipmapLinearFilter;t.generateMipmaps=true;t.needsUpdate=true;return t;
}
const clothMap=clothTexture();
// Triangular staysail has a curved surface and real UVs, not a flat triangle.
function jibGeometry(){
  const n=14,v=[],uv=[],idx=[],rows=[];
  for(let i=0;i<=n;i++){const t=i/n;rows[i]=v.length/3;
    for(let j=0;j<=i;j++){const u=i?j/i:0;
      v.push(Math.sin(u*Math.PI)*Math.sin(t*Math.PI)*.28,4.80-3.22*t,.96+t*(.08+1.82*u));
      uv.push(u,1-t);}
  }
  for(let i=0;i<n;i++)for(let j=0;j<=i;j++){
    const a=rows[i]+j,b=rows[i+1]+j;idx.push(a,b,b+1);if(j<i)idx.push(a,b+1,a+1);
  }
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(v,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(idx);g.computeVertexNormals();return g;
}
const jib=jibGeometry();
const material = (color, options = {}) => new T.MeshStandardMaterial({ color, roughness: .8, ...options });
const materials = {
  hull: material(0xe4c49b, { map: timberMap,roughness:.76 }),
  deck: material(0xffefd1, { map: timberMap, roughness: .91 }),
  timber: material(0x875b36), dark: material(0x283637, { metalness: .22 }),
  rope: material(0x72583d), brass: material(0xd0a75c, { metalness: .18, roughness: .53 }),
  teal: material(0x397e78), red: material(0x934d43),
  cream: material(0xf3e2be,{side:T.DoubleSide,map:clothMap,roughness:1}),
  enemySail: material(0xb65b46,{side:T.DoubleSide,map:clothMap,roughness:1}),
  window: material(0xf0c86c, { emissive: 0xffc778, emissiveIntensity: .32, roughness: .3 }),
};

let ultraNormalMaps=null,shipQuality='medium';
function normalFromMap(map,strength){
  const {data,width,height}=map.image,bytes=new Uint8Array(width*height*4);
  const heightAt=(x,y)=>data[(((y+height)%height)*width+(x+width)%width)*4]/255;
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
    const dx=(heightAt(x-1,y)-heightAt(x+1,y))*strength,dy=(heightAt(x,y-1)-heightAt(x,y+1))*strength;
    const k=1/Math.hypot(dx,dy,1),p=(y*width+x)*4;
    bytes[p]=Math.round(127.5*(1+dx*k));bytes[p+1]=Math.round(127.5*(1+dy*k));bytes[p+2]=Math.round(127.5*(1+k));bytes[p+3]=255;
  }
  const t=new T.DataTexture(bytes,width,height,T.RGBAFormat,T.UnsignedByteType);
  t.wrapS=map.wrapS;t.wrapT=map.wrapT;t.magFilter=T.LinearFilter;t.minFilter=T.LinearMipmapLinearFilter;t.generateMipmaps=true;t.colorSpace=T.NoColorSpace;t.needsUpdate=true;return t;
}
export function setShipQuality(level){
  const ultra=level==='ultra';
  if((shipQuality==='ultra')===ultra){shipQuality=level;return;}
  shipQuality=level;
  if(ultra&&!ultraNormalMaps)ultraNormalMaps={wood:normalFromMap(timberMap,1.6),cloth:normalFromMap(clothMap,.85)};
  for(const [mat,kind] of [[materials.hull,'wood'],[materials.deck,'wood'],[materials.cream,'cloth'],[materials.enemySail,'cloth']]){
    mat.normalMap=ultra?ultraNormalMaps[kind]:null;mat.normalScale.set(.65,.65);mat.needsUpdate=true;
  }
}
function mesh(parent, geometry, mat, x, y, z, sx = 1, sy = 1, sz = 1, rx = 0, ry = 0, rz = 0) {
  const o = new T.Mesh(geometry, mat);
  o.position.set(x, y, z);
  o.scale.set(sx, sy, sz);
  o.rotation.set(rx, ry, rz);
  parent.add(o);
  return o;
}

function rope(parent, a, b, radius, mat = materials.rope) {
  const start = new T.Vector3(...a), end = new T.Vector3(...b);
  const delta = end.clone().sub(start);
  const o = mesh(parent, cylinder, mat, 0, 0, 0, radius, delta.length(), radius);
  o.position.copy(start).add(end).multiplyScalar(.5);
  o.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), delta.normalize());
  return o;
}

// Smooth longitudinal hull profile, shared by deck and hull. Preserve overall
// length, maximum beam, mast positions and the navigation collision radius.
const hullStations=[[-2.25,.25],[-1.88,.64],[-1.1,.90],[0,.98],[.9,.88],[1.73,.48],[2.42,.015]];
function sampledHull(){
  const result=[];
  for(let i=0;i<hullStations.length-1;i++){
    const [z0,w0]=hullStations[i],[z1,w1]=hullStations[i+1];
    const prev=hullStations[Math.max(0,i-1)],next=hullStations[Math.min(hullStations.length-1,i+2)];
    const m0=(w1-prev[1])/(z1-prev[0]),m1=(next[1]-w0)/(next[0]-z0),dz=z1-z0;
    for(let k=0;k<4;k++){
      const t=k/4,t2=t*t,t3=t2*t;
      const w=(2*t3-3*t2+1)*w0+(t3-2*t2+t)*dz*m0+(-2*t3+3*t2)*w1+(t3-t2)*dz*m1;
      result.push([z0+dz*t,Math.max(.015,Math.min(.98,w))]);
    }
  }
  result.push(hullStations[hullStations.length-1]);return result;
}
const sections=sampledHull();
const crossSection=[[-1,.95],[-1.015,.68],[-.98,.36],[-.86,.10],[-.65,-.10],[-.34,-.265],[0,-.32],[.34,-.265],[.65,-.10],[.86,.10],[.98,.36],[1.015,.68],[1,.95]];
function hullGeometry() {
  const positions = [], uv = [], indices = [];
  for (const [z, w] of sections) {
    for (const [x,y] of crossSection) {
      positions.push(x*w,y,z);
      uv.push(z * .45 + 1, y * .38 + .2);
    }
  }
  for (let i = 0; i < sections.length - 1; i++) {
    for (let j=0;j<crossSection.length-1;j++) {
      const n=crossSection.length,a=i*n+j,b=a+1,c=a+n,d=b+n;
      indices.push(a, b, c, b, d, c);
    }
  }
  // Close the stern and stem with independent vertices for crisp edge normals.
  for(const end of [0,sections.length-1]){
    const [z,w]=sections[end],start=positions.length/3,center=start+crossSection.length;
    for(const [x,y] of crossSection){positions.push(x*w,y,z);uv.push(x*.5+.5,y*.5+.2);}
    positions.push(0,.42,z);uv.push(.5,.42);
    for(let j=0;j<crossSection.length;j++){
      const a=start+j,b=start+(j+1)%crossSection.length;
      if(end===0)indices.push(center,b,a);else indices.push(center,a,b);
    }
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}
const hull = hullGeometry();
const deck=deckGeometry();

function deckGeometry() {
  const outline=[...sections.slice().reverse().map(([z,w])=>[w*.985,z]),...sections.map(([z,w])=>[-w*.985,z])];
  const positions = [0, .965, 0], uv = [.5, .5], indices = [];
  for (const [x, z] of outline) { positions.push(x, .965, z); uv.push(.5+z*.64,.5+x*.64); }
  for (let i = 0; i < outline.length; i++) indices.push(0, i + 1, 1 + (i + 1) % outline.length);
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

// A curved band follows the actual hull profile. Use continuous surfaces
// instead of many separate rods; upper and lower boundaries follow the sheer.
function hullBand(side,y0,y1,offset=.018){
  const v=[],uv=[],idx=[];
  function widthAt(y){
    for(let i=0;i<crossSection.length-1;i++){
      const [x0,a]=crossSection[i],[x1,b]=crossSection[i+1];
      if(x0>0||x1>0||y>Math.max(a,b)||y<Math.min(a,b)||a===b)continue;
      return Math.abs(x0+(x1-x0)*(y-a)/(b-a));
    }
    return 1;
  }
  for(const [z,w] of sections){
    for(const y of [y0,y1]){v.push(side*(w*widthAt(y)+offset),y,z);uv.push(z*.45+.5,y);}
  }
  for(let i=0;i<sections.length-1;i++){const a=i*2,b=a+1,c=a+2,e=a+3;if(side>0)idx.push(a,b,c,b,e,c);else idx.push(a,c,b,b,c,e);}
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(v,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(idx);g.computeVertexNormals();return g;
}
const bands=[-1,1].map(side=>({side,accent:hullBand(side,.69,.88),wale:hullBand(side,.47,.56,.024),trim:hullBand(side,.89,.93,.025),lower:hullBand(side,.18,.24,.021)}));
// Compact flared stern gallery, with deliberately crisp faces.
function galleryGeometry(){
  const v=[],uv=[],idx=[];
  const shape=[[-.71,1.08,-1.30],[.71,1.08,-1.30],[.56,1.08,-2.16],[-.56,1.08,-2.16],[-.79,1.60,-1.30],[.79,1.60,-1.30],[.66,1.60,-2.13],[-.66,1.60,-2.13]];
  for(const face of [[0,3,2,1],[4,5,6,7],[0,4,7,3],[1,2,6,5],[3,7,6,2],[0,1,5,4]]){
    const a=v.length/3;for(let i=0;i<4;i++){v.push(...shape[face[i]]);uv.push(i===1||i===2?1:0,i>=2?1:0);}idx.push(a,a+1,a+2,a,a+2,a+3);
  }
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(v,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(idx);g.computeVertexNormals();return g;
}
const gallery=galleryGeometry();
// Merge fixed components by material once, with no external build or utilities.
function mergeFixed(source) {
  source.updateMatrixWorld(true);
  const groups = new Map();
  source.traverse(o => {
    if (!o.isMesh) return;
    if (!groups.has(o.material)) groups.set(o.material, []);
    const geometry = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
    geometry.applyMatrix4(o.matrixWorld);
    groups.get(o.material).push(geometry);
  });
  const result = new T.Group();
  for (const [mat, geometries] of groups) {
    const vertexCount = geometries.reduce((n, g) => n + g.attributes.position.count, 0);
    const positions = new Float32Array(vertexCount * 3);
    const normals = new Float32Array(vertexCount * 3);
    const uv = new Float32Array(vertexCount * 2);
    let offset = 0;
    for (const geometry of geometries) {
      const count = geometry.attributes.position.count;
      positions.set(geometry.attributes.position.array, offset * 3);
      normals.set(geometry.attributes.normal.array, offset * 3);
      if (geometry.attributes.uv) uv.set(geometry.attributes.uv.array, offset * 2);
      offset += count;
      geometry.dispose();
    }
    const geometry = new T.BufferGeometry();
    geometry.setAttribute('position', new T.BufferAttribute(positions, 3));
    geometry.setAttribute('normal', new T.BufferAttribute(normals, 3));
    geometry.setAttribute('uv', new T.BufferAttribute(uv, 2));
    geometry.computeBoundingSphere();
    const o = new T.Mesh(geometry, mat);
    o.castShadow = o.receiveShadow = true;
    result.add(o);
  }
  return result;
}

function fixedModel(enemy) {
  if (templates.has(enemy)) return templates.get(enemy);
  const g = new T.Group();
  mesh(g, hull, materials.hull, 0, 0, 0);
  mesh(g,deck,materials.deck,0,0,0);
  const accent = enemy ? materials.red : materials.teal;
  for(const b of bands){
    mesh(g,b.accent,accent,0,0,0);
    mesh(g,b.wale,materials.timber,0,0,0);
    mesh(g,b.trim,materials.brass,0,0,0);
    mesh(g,b.lower,materials.timber,0,0,0);
  }
  for (const side of [-1, 1]) {
    const contours = [[-1.82, .64], [-1.05, .9], [0, .98], [.9, .88], [1.7, .48], [2.38, .025]];
    for (let i = 0; i < contours.length - 1; i++) {
      const [z0, x0] = contours[i], [z1, x1] = contours[i + 1];
      rope(g,[x0*side,.57,z0],[x1*side,.57,z1],.026,materials.brass);
      if (i < 4) {
        rope(g, [x0 * side, 1.0, z0], [x0 * side, 1.22, z0], .025, materials.timber);
        rope(g, [x0 * side, 1.22, z0], [x1 * side, 1.22, z1], .027, materials.timber);
      }
    }
    for (let i = 0; i < 3; i++) {
      const z = -.92 + i * .64;
      mesh(g, box, materials.dark, side * .94, .72, z, .08, .27, .33);
      mesh(g, cylinder, materials.dark, side * 1.03, .94, z, .10, .48, .10, 0, 0, Math.PI / 2);
      mesh(g, box, materials.timber, side * .69, 1.02, z, .40, .12, .33);
    }
  }
  // Raised stern cabin and window band make the heading readable at a glance.
  mesh(g,gallery,materials.hull,0,0,0);
  mesh(g,box,materials.deck,0,1.63,-1.73,1.48,.10,.89);
  // Raised quarterdeck with trim, rail and five-step companionway.
  mesh(g,box,accent,0,1.57,-1.73,1.49,.08,.91);
  for(const side of [-1,1]){
    for(let i=0;i<5;i++){
      const z=-1.87+i*.18;
      mesh(g,box,materials.timber,side*.67,1.71,z,.045,.24,.045);
    }
    rope(g,[side*.67,1.83,-1.90],[side*.67,1.83,-1.04],.035,materials.brass);
    rope(g,[side*.67,1.68,-1.90],[side*.67,1.68,-1.04],.022,materials.timber);
    for(let i=0;i<4;i++){
      const y=1.02+i*.135,z=-.65-i*.115;
      mesh(g,box,materials.deck,side*.31,y,z,.27,.11,.14);
    }
    rope(g,[side*.47,1.15,-.59],[side*.47,1.65,-1.06],.025,materials.timber);
  }
  rope(g,[-.67,1.83,-1.90],[.67,1.83,-1.90],.035,materials.brass);
  for (const x of [-.38, 0, .38]) {
    mesh(g, box, materials.dark, x, 1.28, -2.175, .29, .30, .04);
    mesh(g, box, materials.window, x, 1.28, -2.20, .22, .21, .03);
    mesh(g, box, materials.brass, x, 1.28, -2.22, .025, .24, .025);
    mesh(g,box,materials.brass,x,1.28,-2.23,.24,.023,.025);
    for(const dx of [-.125,.125])mesh(g,box,materials.timber,x+dx,1.28,-2.22,.025,.27,.03);
    for(const y of [1.15,1.415])mesh(g,box,materials.brass,x,y,-2.22,.28,.025,.03);
  }
  mesh(g,box,accent,0,1.49,-2.19,1.37,.1,.06);
  mesh(g,box,materials.brass,0,1.12,-2.22,1.34,.045,.07);
  for(const side of [-1,1]){
    mesh(g,box,materials.brass,side*.67,1.30,-2.15,.045,.40,.06);
    mesh(g,box,materials.window,side*.66,1.30,-1.40,.035,.23,.25);
    for(const z of [-1.52,-.65,.18])mesh(g,box,materials.brass,side*.86,.78,z,.06,.045,.12);
    mesh(g,cylinder,materials.timber,side*.33,1.20,.12,.17,.36,.17);
    mesh(g,cylinder,materials.dark,side*.33,1.26,.12,.18,.045,.18);
  }
  // Hatch, rope drums, and a small wheel add recognisable deck details.
  mesh(g, box, materials.dark, 0, 1.02, -.55, .66, .05, .44);
  for (let i = 0; i < 5; i++) mesh(g, box, materials.timber, -.26 + i * .13, 1.055, -.55, .055, .025, .41);
  for (const x of [-.42, .42]) mesh(g, cylinder, materials.timber, x, 1.18, 1.12, .17, .36, .17);
  // Deck fittings: grating, capstan, brass compass and lashed cargo.
  for(let i=0;i<4;i++)mesh(g,box,materials.timber,0,1.073,-.72+i*.11,.62,.025,.035);
  mesh(g,cylinder,materials.timber,0,1.18,.05,.17,.40,.17);
  for(const y of [1.04,1.34])mesh(g,cylinder,materials.brass,0,y,.05,.185,.045,.185);
  for(let i=0;i<4;i++){const a=i*Math.PI/2;rope(g,[0,1.33,.05],[Math.cos(a)*.33,1.33,.05+Math.sin(a)*.33],.025,materials.timber);}
  mesh(g,cylinder,materials.brass,0,1.75,-1.58,.12,.08,.12);
  mesh(g,cylinder,materials.dark,0,1.80,-1.58,.08,.018,.08);
  const coil=new T.TorusGeometry(.13,.022,5,12);
  for(const side of [-1,1]){
    for(let i=0;i<3;i++)mesh(g,coil,materials.rope,side*.62,1.005+i*.027,.75,1,1,1,Math.PI/2);
    mesh(g,box,materials.hull,side*.34,1.13,1.40,.33,.31,.36);
    for(const dx of [-.09,.09])mesh(g,box,materials.dark,side*.34+dx,1.29,1.40,.032,.025,.37);
  }
  const wheel = new T.TorusGeometry(.23, .025, 5, 20);
  mesh(g, wheel, materials.brass, 0, 1.95, -1.45);
  for (let i = 0; i < 6; i++) {
    const a = i * Math.PI / 3;
    rope(g, [0, 1.95, -1.45], [Math.cos(a) * .29, 1.95 + Math.sin(a) * .29, -1.45], .018, materials.timber);
  }

  for (const { z, height, width } of MASTS) {
    mesh(g, cylinder, materials.timber, 0, (height + .93) / 2, z, .065, height - .93, .065);
    const yardHeights = [{ y: height - .44, w: width * .74 }, { y: height - 1.7, w: width }];
    for (const { y, w } of yardHeights) rope(g, [-w / 2 - .1, y, z], [w / 2 + .1, y, z], .045, materials.timber);
    for (const side of [-1, 1]) {
      for (const shift of [-.3, .3]) rope(g, [side * .82, 1.0, z + shift], [0, height - .12, z], .016);
      rope(g, [side * width * .47, height - 1.68, z], [0, height - .42, z], .012);
    }
    // Narrow ratline steps, visible without costly individual rope meshes.
    for(let i=0;i<9;i++){
      const y=1.28+i*.27,f=1-(y-1)/(height-1);
      for(const side of [-1,1])rope(g,[side*.82*f,y,z-.3*f],[side*.82*f,y,z+.3*f],.009);
    }
    // Mast platform, bindings and yard blocks; use the existing material batches.
    mesh(g,cylinder,materials.timber,0,height-1.11,z,.27,.075,.27);
    mesh(g,cylinder,accent,0,height-1.06,z,.28,.055,.28);
    for(const y of [1.15,height-1.75,height-.48])mesh(g,cylinder,materials.brass,0,y,z,.085,.055,.085);
    for(const side of [-1,1]){
      const x=side*width*.42;
      mesh(g,box,materials.timber,x,height-1.64,z,.075,.13,.075);
      rope(g,[x,height-1.64,z],[side*.70,1.05,z+.36],.010);
    }
    mesh(g, cylinder, accent, 0, height - .04, z, .18, .13, .18);
  }
  rope(g, [0, .98, 1.55], [0, 1.5, 2.85], .054, materials.timber);
  rope(g,[0,1.5,2.85],[0,MASTS[1].height-.25,MASTS[1].z],.015);
  rope(g,[0,MASTS[1].height-.14,MASTS[1].z],[0,MASTS[0].height-.15,MASTS[0].z],.014);
  rope(g,[0,MASTS[0].height-.16,MASTS[0].z],[0,MIZZEN.height-.12,MIZZEN.z],.013);
  const mz=MIZZEN.z,mh=MIZZEN.height;
  rope(g,[0,1.64,mz],[0,mh,mz],.045,materials.timber);
  rope(g,[0,mh-.40,mz],[0,mh-.10,-2.42],.031,materials.timber);
  rope(g,[0,1.96,mz],[0,1.96,-2.58],.037,materials.timber);
  for(const side of [-1,1]){
    rope(g,[side*.57,1.72,-2.03],[0,mh-.14,mz],.012);
    rope(g,[side*.52,1.75,-1.36],[0,mh-.14,mz],.012);
    rope(g,[side*.56,1.77,-2.03],[0,1.96,-2.58],.010);
  }
  mesh(g,cylinder,accent,0,mh-.02,mz,.10,.09,.10);
  // Finishing details are merged into existing material batches.
  // Jib is animated separately with the aft sail.
  for(const side of [-1,1]){
    for(let i=0;i<6;i++){
      const z=-1.60+i*.53,w=.70+.21*Math.sin((i+1)*Math.PI/7);
      mesh(g,box,materials.timber,side*w,1.085,z,.045,.20,.055);
    }
    const x=side*.53;
    mesh(g,cylinder,materials.dark,x,1.79,-1.98,.045,.32,.045);
    mesh(g,box,materials.brass,x,1.93,-1.98,.19,.24,.19);
    mesh(g,box,materials.window,x,1.93,-2.09,.115,.15,.035);
    mesh(g,box,materials.dark,x,2.075,-1.98,.23,.055,.23);
    rope(g,[side*.76,1.21,-1.05],[side*.64,1.21,-1.85],.025,materials.brass);
  }
  mesh(g,box,accent,0,1.69,-2.15,.84,.16,.065);
  mesh(g,box,materials.brass,0,1.69,-2.19,.18,.09,.028);
  // Bow ornament, stem reinforcement, anchor and ornamental stern crest.
  rope(g,[0,.15,2.38],[0,1.04,2.42],.060,materials.brass);
  rope(g,[0,1.04,2.42],[0,1.50,2.85],.042,materials.brass);
  const ornament=new T.SphereGeometry(1,8,6);
  mesh(g,ornament,materials.brass,0,1.22,2.49,.12,.20,.13);
  mesh(g,ornament,materials.brass,0,1.69,-2.22,.14,.12,.045);
  for(const side of [-1,1]){
    // Small anchor silhouette on each bow side.
    const x=side*.51,z=1.59;
    rope(g,[x,.42,z],[x,.95,z],.035,materials.dark);
    rope(g,[x,.79,z-.15],[x,.79,z+.15],.030,materials.dark);
    rope(g,[x,.42,z],[x,.50,z-.18],.035,materials.dark);
    rope(g,[x,.42,z],[x,.50,z+.18],.035,materials.dark);
    mesh(g,coil,materials.brass,x,.95,z,.48,.48,.48,0,Math.PI/2);
    rope(g,[side*.48,1.01,1.66],[0,1.10,2.38],.019,materials.rope);
  }
  // Metal cannon collars, breeching ropes and stern details are merged
  // with existing materials; no per-fitting draw call.
  for(const side of [-1,1])for(let i=0;i<3;i++){
    const z=-.92+i*.64;
    mesh(g,cylinder,materials.brass,side*1.21,.94,z,.115,.045,.115,0,0,Math.PI/2);
    rope(g,[side*.58,1.09,z-.16],[side*.82,1.02,z+.17],.016);
  }
  for(const side of [-1,1]){
    mesh(g,box,materials.timber,side*.53,1.04,-.43,.30,.13,.36);
    mesh(g,box,materials.brass,side*.53,1.12,-.43,.30,.035,.075);
    rope(g,[side*.55,1.05,1.08],[side*.79,1.25,1.27],.016);
  }
  // Bow cannon matches the forward-firing gameplay.
  mesh(g, cylinder, materials.dark, 0, 1.14, 1.69, .11, .58, .11, Math.PI / 2);
  mesh(g, box, materials.timber, 0, 1.04, 1.48, .36, .16, .43);
  const result = mergeFixed(g);
  templates.set(enemy, result);
  return result;
}

function addSail(visual, enemy, width, height, top, z, phase) {
  const geometry = sailGeometry.clone();
  const position = geometry.attributes.position;
  const base = new Float32Array(position.array.length);
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i), y = position.getY(i);
    const t=.5-y;
    const billow=Math.cos(x*Math.PI)*Math.sin(t*Math.PI*.85)*.69+.027*Math.cos(x*Math.PI*8)*Math.sin(t*Math.PI)+.016*Math.sin(x*Math.PI*3+t*4)*t;
    const taper=1-.075*Math.sin(t*Math.PI);
    const foot=.085*Math.cos(x*Math.PI)*t*t;
    position.setXYZ(i,x*width*taper,y*height+foot,billow);
  }
  base.set(position.array);
  geometry.computeVertexNormals();
  const sail = new T.Mesh(geometry, enemy ? materials.enemySail : materials.cream);
  sail.position.set(0, top - height / 2, z);
  sail.castShadow = true;
  sail.receiveShadow = true;
  visual.add(sail);
  return { mesh: sail, base, phase, width, height };
}

function aftSailGeometry(){
  const nx=10,ny=10,v=[],uv=[],idx=[];
  for(let j=0;j<=ny;j++)for(let i=0;i<=nx;i++){
    const u=i/nx,t=j/ny,z=MIZZEN.z-u*(.68+.17*t),y=(MIZZEN.height-.42+.30*u)*(1-t)+(1.99+.025*Math.sin(u*Math.PI))*t;
    v.push(.16*Math.sin(u*Math.PI)*Math.sin(t*Math.PI),y,z);uv.push(u,1-t);
  }
  for(let j=0;j<ny;j++)for(let i=0;i<nx;i++){const a=j*(nx+1)+i,b=a+1,c=a+nx+1,e=c+1;idx.push(a,c,b,b,c,e);}
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(v,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(idx);g.computeVertexNormals();return g;
}
const aftSail=aftSailGeometry();
function addLongitudinalSail(visual,enemy,template,phase){
  const geo=template.clone(),sail=new T.Mesh(geo,enemy?materials.enemySail:materials.cream);
  sail.castShadow=sail.receiveShadow=true;visual.add(sail);
  return {mesh:sail,base:new Float32Array(geo.attributes.position.array),phase,axis:'x'};
}
export function setShipNightLight(amount){materials.window.emissiveIntensity=.20+1.55*Math.max(0,Math.min(1,amount));}
export function createShip({ enemy = false } = {}) {
  const root = new T.Group();
  root.name = enemy ? 'Corsair' : 'Hai Trinh';
  const visual = new T.Group();
  root.add(visual);
  visual.add(fixedModel(enemy).clone());
  const sails = [];
  for (const { z, height, width, phase } of MASTS) {
    sails.push(addSail(visual, enemy, width * .74, .94, height - .46, z, phase));
    sails.push(addSail(visual, enemy, width, 1.50, height - 1.72, z, phase + 1));
  }
  sails.push(addLongitudinalSail(visual,enemy,jib,3.8),addLongitudinalSail(visual,enemy,aftSail,5.1));
  const flagGeo = flagGeometry.clone();
  const flag = new T.Mesh(flagGeo, enemy ? materials.red : materials.teal);
  flag.material = flag.material.clone();
  flag.material.side = T.DoubleSide;
  flag.position.set(.44,MASTS[0].height-.03,MASTS[0].z);
  flag.castShadow = true;
  visual.add(flag);
  root.userData.visual = visual;
  root.userData.sails = sails;
  root.userData.flag = flag;
  root.userData.phase = enemy ? 1.3 : 0;
  root.userData.animationFrame = 0;
  root.userData.damageStage=0;
  for(const sail of sails)sail.originalIndex=sail.mesh.geometry.index.clone();
  return root;
}

// Cosmetic sail tears only: preserve the original index, and rebuild
// topology only when crossing a damage threshold, never every frame.
export function setShipDamage(ship,fraction){
  const stage=fraction<=.34?2:fraction<=.67?1:0;
  if(ship.userData.damageStage===stage)return;
  ship.userData.damageStage=stage;
  for(const [k,sail] of ship.userData.sails.entries()){
    if(sail.axis==='x'||(k!==1&&k!==3))continue;
    const g=sail.mesh.geometry,src=sail.originalIndex.array,uv=g.attributes.uv,idx=[];
    for(let i=0;i<src.length;i+=3){
      const a=src[i],b=src[i+1],c=src[i+2],x=(uv.getX(a)+uv.getX(b)+uv.getX(c))/3,y=(uv.getY(a)+uv.getY(b)+uv.getY(c))/3;
      const hole=(x-(k===1?.71:.29))**2+(y-.32)**2;
      if(stage>=1&&k===1&&hole<.013)continue;
      if(stage>=2&&(hole<.039||(y<.19+.07*Math.sin(x*31)&&x>.36&&x<.82)))continue;
      idx.push(a,b,c);
    }
    g.setIndex(stage===0?sail.originalIndex.clone():idx);g.computeVertexNormals();
  }
}
export function animateShip(ship, time, speed = 0, roughness = 0, steer = 0) {
  const { visual, sails, flag, phase } = ship.userData;
  if (!visual) return;
  const sea = 1 + Math.max(0, roughness) * 1.15;
  visual.position.y = Math.sin(time * 1.65 + phase) * .075 * sea;
  visual.rotation.x = Math.sin(time * 1.12 + phase) * .024 * sea;
  visual.rotation.z = Math.sin(time * 1.45 + phase) * .037 * sea + steer * Math.min(Math.abs(speed) / 10, 1) * -.05;
  const breeze = (.7 + Math.min(Math.abs(speed) / 10, 1) * .3 + Math.max(0, roughness) * .3)*(1-.09*(ship.userData.damageStage||0));
  ship.userData.animationFrame++;
  if(ship.userData.farCloth&&ship.userData.animationFrame%6!==0)return;
  for (const sail of sails) {
    const position = sail.mesh.geometry.attributes.position;
    if(sail.axis==='x'){
      const uv=sail.mesh.geometry.attributes.uv;
      for(let i=0;i<position.count;i++){
        const u=uv.getX(i),v=uv.getY(i),edge=Math.sin(Math.PI*u)*Math.sin(Math.PI*v);
        position.setX(i,sail.base[i*3]*breeze+edge*.065*Math.sin(time*2.7+u*5+sail.phase)*(1+roughness*.35));
      }
      position.needsUpdate=true;continue;
    }
    for (let i = 0; i < position.count; i++) {
      const x = sail.base[i * 3], y = sail.base[i * 3 + 1];
      const edge = Math.max(0, .5 - y / sail.height);
      const flutter=(Math.sin(time*2.5+x*3.3+sail.phase)*.030+Math.sin(time*4.1-x*5.2+sail.phase)*.012)*edge*(1+roughness*.35);
      position.setZ(i, sail.base[i * 3 + 2] * breeze + flutter);
    }
    position.needsUpdate = true;
  }
  const fp = flag.geometry.attributes.position;
  for (let i = 0; i < fp.count; i++) {
    const x = fp.getX(i), flex = (x + .44) / .88;
    fp.setZ(i, Math.sin(time * 5 + x * 7) * .11 * flex);
  }
  fp.needsUpdate = true;
  // Normals follow the deformed cloth at a lower rate than vertex animation.
  if(ship.userData.animationFrame%(ship.userData.farCloth?12:4)===0){
    for (const sail of sails) sail.mesh.geometry.computeVertexNormals();
    flag.geometry.computeVertexNormals();
  }
}
