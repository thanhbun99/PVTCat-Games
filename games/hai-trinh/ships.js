import * as T from '../../shared/three.js';

// Models share their fixed hull, rigging and deck meshes. Only sail/flag vertices
// and the visual child move; navigation always owns the ship root and heading.
const box = new T.BoxGeometry(1, 1, 1);
const cylinder = new T.CylinderGeometry(1, 1, 1, 8);
const templates = new Map();
const sailGeometry = new T.PlaneGeometry(1, 1, 16, 10);
const flagGeometry = new T.PlaneGeometry(.88, .33, 16, 3);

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
      v.push(Math.sin(u*Math.PI)*Math.sin(t*Math.PI)*.34,4.76-3.18*t, .73+t*(.15+1.79*u));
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
  hull: material(0xf2d5a5, { map: timberMap }),
  deck: material(0xffe6bb, { map: timberMap, roughness: .94 }),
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

function deckGeometry() {
  const outline=[...sections.slice().reverse().map(([z,w])=>[w*.985,z]),...sections.map(([z,w])=>[-w*.985,z])];
  const positions = [0, .965, 0], uv = [.5, .5], indices = [];
  for (const [x, z] of outline) { positions.push(x, .965, z); uv.push(z*.64,x*.64); }
  for (let i = 0; i < outline.length; i++) indices.push(0, i + 1, 1 + (i + 1) % outline.length);
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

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
  mesh(g, deckGeometry(), materials.deck, 0, 0, 0);
  const accent = enemy ? materials.red : materials.teal;
  for (const side of [-1, 1]) {
    const contours = [[-1.82, .64], [-1.05, .9], [0, .98], [.9, .88], [1.7, .48], [2.38, .025]];
    for (let i = 0; i < contours.length - 1; i++) {
      const [z0, x0] = contours[i], [z1, x1] = contours[i + 1];
      rope(g, [x0 * side, .86, z0], [x1 * side, .86, z1], .068, accent);
      rope(g,[x0*side,.57,z0],[x1*side,.57,z1],.045,materials.brass);
      rope(g,[x0*side*.97,.32,z0],[x1*side*.97,.32,z1],.022,materials.timber);
      rope(g,[x0*side*.985,.75,z0],[x1*side*.985,.75,z1],.023,materials.timber);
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
  mesh(g, box, materials.hull, 0, 1.26, -1.48, 1.30, .58, .75);
  mesh(g, box, materials.deck, 0, 1.59, -1.48, 1.44, .10, .92);
  // Raised quarterdeck with trim, rail and five-step companionway.
  mesh(g,box,accent,0,1.53,-1.48,1.46,.085,.94);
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
  for (const x of [-.42, 0, .42]) {
    mesh(g, box, materials.dark, x, 1.28, -1.87, .31, .30, .04);
    mesh(g, box, materials.window, x, 1.28, -1.90, .22, .21, .03);
    mesh(g, box, materials.brass, x, 1.28, -1.92, .025, .24, .025);
    mesh(g,box,materials.brass,x,1.28,-1.93,.24,.023,.025);
    for(const dx of [-.125,.125])mesh(g,box,materials.timber,x+dx,1.28,-1.92,.025,.27,.03);
    for(const y of [1.15,1.415])mesh(g,box,materials.brass,x,y,-1.92,.28,.025,.03);
  }
  mesh(g,box,accent,0,1.49,-1.89,1.37,.1,.06);
  mesh(g,box,materials.brass,0,1.12,-1.92,1.34,.045,.07);
  for(const side of [-1,1]){
    mesh(g,box,materials.brass,side*.67,1.30,-1.85,.045,.40,.06);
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

  const masts = [{ z: -.95, height: 4.55, width: 2.12 }, { z: .62, height: 5.18, width: 2.64 }];
  for (const { z, height, width } of masts) {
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
  rope(g, [0, 1.5, 2.85], [0, 4.95, .62], .015);
  rope(g, [0, 4.95, .62], [0, 4.48, -.95], .014);
  rope(g, [0, 4.48, -.95], [0, 1.66, -2.0], .014);
  // Finishing details are merged into existing material batches.
  mesh(g,jib,enemy?materials.enemySail:materials.cream,0,0,0);
  for(const side of [-1,1]){
    for(let i=0;i<6;i++){
      const z=-1.60+i*.53,w=.70+.21*Math.sin((i+1)*Math.PI/7);
      mesh(g,box,materials.timber,side*w,1.085,z,.045,.20,.055);
    }
    const x=side*.53;
    mesh(g,cylinder,materials.dark,x,1.79,-1.84,.045,.32,.045);
    mesh(g,box,materials.brass,x,1.93,-1.84,.19,.24,.19);
    mesh(g,box,materials.window,x,1.93,-1.95,.115,.15,.035);
    mesh(g,box,materials.dark,x,2.075,-1.84,.23,.055,.23);
    rope(g,[side*.76,1.21,-1.05],[side*.64,1.21,-1.85],.025,materials.brass);
  }
  mesh(g,box,enemy?materials.red:materials.teal,0,1.67,-1.90,.73,.16,.065);
  mesh(g,box,materials.brass,0,1.67,-1.94,.18,.09,.028);
  // Bow ornament, stem reinforcement, anchor and ornamental stern crest.
  rope(g,[0,.15,2.38],[0,1.04,2.42],.060,materials.brass);
  rope(g,[0,1.04,2.42],[0,1.50,2.85],.042,materials.brass);
  const ornament=new T.SphereGeometry(1,8,6);
  mesh(g,ornament,materials.brass,0,1.22,2.49,.12,.20,.13);
  mesh(g,ornament,materials.brass,0,1.66,-1.96,.14,.12,.045);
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

export function createShip({ enemy = false } = {}) {
  const root = new T.Group();
  root.name = enemy ? 'Corsair' : 'Hai Trinh';
  const visual = new T.Group();
  root.add(visual);
  visual.add(fixedModel(enemy).clone());
  const sails = [];
  for (const { z, height, width, phase } of [
    { z: -.95, height: 4.55, width: 2.12, phase: .7 },
    { z: .62, height: 5.18, width: 2.64, phase: 2.1 },
  ]) {
    sails.push(addSail(visual, enemy, width * .74, .94, height - .46, z, phase));
    sails.push(addSail(visual, enemy, width, 1.50, height - 1.72, z, phase + 1));
  }
  const flagGeo = flagGeometry.clone();
  const flag = new T.Mesh(flagGeo, enemy ? materials.red : materials.teal);
  flag.material = flag.material.clone();
  flag.material.side = T.DoubleSide;
  flag.position.set(.44, 5.15, .62);
  flag.castShadow = true;
  visual.add(flag);
  root.userData.visual = visual;
  root.userData.sails = sails;
  root.userData.flag = flag;
  root.userData.phase = enemy ? 1.3 : 0;
  root.userData.animationFrame = 0;
  return root;
}

export function animateShip(ship, time, speed = 0, roughness = 0, steer = 0) {
  const { visual, sails, flag, phase } = ship.userData;
  if (!visual) return;
  const sea = 1 + Math.max(0, roughness) * 1.15;
  visual.position.y = Math.sin(time * 1.65 + phase) * .075 * sea;
  visual.rotation.x = Math.sin(time * 1.12 + phase) * .024 * sea;
  visual.rotation.z = Math.sin(time * 1.45 + phase) * .037 * sea + steer * Math.min(Math.abs(speed) / 10, 1) * -.05;
  const breeze = .7 + Math.min(Math.abs(speed) / 10, 1) * .3 + Math.max(0, roughness) * .3;
  for (const sail of sails) {
    const position = sail.mesh.geometry.attributes.position;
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
  ship.userData.animationFrame++;
  if (ship.userData.animationFrame % 4 === 0) {
    for (const sail of sails) sail.mesh.geometry.computeVertexNormals();
    flag.geometry.computeVertexNormals();
  }
}
