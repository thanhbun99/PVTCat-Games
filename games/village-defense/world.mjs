import * as T from '../../shared/three.js';
import {START,FIELDS,ROADS,TYPES,height,roadDistance,random} from './domain.mjs?v=0.2.0';

// All art is generated locally. No new asset/CDN dependency, no oversized people.
export function createWorld(scene,renderer){
 const rng=random(8421),rr=(a,b)=>a+(b-a)*rng();
 const boxG=new T.BoxGeometry(1,1,1),cylG=new T.CylinderGeometry(1,1,1,9),coneG=new T.ConeGeometry(1,1,9),ballG=new T.SphereGeometry(1,8,6),cardG=new T.PlaneGeometry(1,1);
 function tex(size,paint){const c=document.createElement('canvas');c.width=c.height=size;paint(c.getContext('2d'),size);const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;t.anisotropy=Math.min(8,renderer.capabilities.getMaxAnisotropy());return t;}
 function surface(kind){return tex(256,(g,n)=>{
  const base={plaster:'#b5ac91',wood:'#63533e',stone:'#7e8178',tile:'#6d6c61',thatch:'#88764d',soil:'#736746'}[kind];g.fillStyle=base;g.fillRect(0,0,n,n);
  for(let i=0;i<6500;i++){g.fillStyle=rng()>.5?'#eee4c6':'#2e3027';g.globalAlpha=rr(.03,.13);g.fillRect(rr(0,n),rr(0,n),rr(1,4),rr(1,4));}g.globalAlpha=1;
  if(kind==='wood'){for(let i=0;i<120;i++){g.strokeStyle=i%3?'#3e352544':'#a48e6544';g.lineWidth=rr(.3,1.3);let x=rr(0,n);g.beginPath();g.moveTo(x,0);g.bezierCurveTo(x+rr(-8,8),70,x+rr(-8,8),180,x+rr(-3,3),n);g.stroke();}}
  if(kind==='tile'||kind==='stone'){const h=kind==='tile'?24:43,w=kind==='tile'?34:65;for(let y=-h;y<n;y+=h)for(let x=-w;x<n;x+=w){const xx=x+((y/h)%2)*w/2;g.fillStyle=`rgba(18,23,17,${rr(.18,.4)})`;g.fillRect(xx,y,w-1,h-1);g.fillStyle=kind==='tile'?`hsl(${rr(38,54)},${rr(5,9)}%,${rr(34,40)}%)`:`hsl(47,6%,${rr(37,52)}%)`;g.fillRect(xx+1,y+1,w-3,h-4);g.fillStyle='#cec1a022';g.fillRect(xx+1,y+1,w-4,2);}}
  if(kind==='thatch'){for(let i=0;i<2200;i++){g.strokeStyle=rng()<.5?'#cebb8455':'#3e372a66';g.lineWidth=rr(.35,1);const x=rr(0,n),y=rr(-20,n);g.beginPath();g.moveTo(x,y);g.lineTo(x+rr(-3,3),y+rr(8,40));g.stroke();}}
 });}
 const maps=Object.fromEntries(['plaster','wood','stone','tile','thatch','soil'].map(k=>[k,surface(k)]));
 for(const k of ['tile','stone','thatch','wood']){maps[k].wrapS=maps[k].wrapT=T.RepeatWrapping;maps[k].repeat.set(k==='tile'?3:2,k==='tile'?4:2);}
 const mat=(color,map,extra={})=>new T.MeshStandardMaterial({color,map:map||null,roughness:.94,...extra});
 const M={plaster:mat(0xc9c2a8,maps.plaster),ochre:mat(0xc2ac82,maps.plaster),lime:mat(0xd4cdb9,maps.plaster),wood:mat(0xa58c65,maps.wood),timber:mat(0x88755e,maps.wood),stone:mat(0xb5b6aa,maps.stone),tile:mat(0xb9b9af,maps.tile),thatch:mat(0xd0ba87,maps.thatch),dark:mat(0x272b25),iron:mat(0x565e58,null,{metalness:.5}),skin:mat(0xc2a17e),cloth:[mat(0x6a6b55),mat(0x6d7f80),mat(0x84624a)],pants:mat(0x494941),leaf:null,crop:mat(0x949862),wheat:mat(0xb4a168),grass:mat(0x768255),light:mat(0xefc16d,null,{emissive:0xc7872a,emissiveIntensity:.3})};
 for(const k of ['plaster','ochre','lime','wood','timber','stone','tile','thatch']){M[k].bumpMap=M[k].map;M[k].bumpScale=k==='stone'?.065:.025;}
 function part(g,geo,m,p,s,rot){const o=new T.Mesh(geo,m);o.position.set(...p);o.scale.set(...s);if(rot)o.rotation.set(...rot);o.castShadow=true;o.receiveShadow=true;g.add(o);return o;}
 const box=(g,w,h,d,x,y,z,m,rot)=>part(g,boxG,m,[x,y,z],[w,h,d],rot);
 const cyl=(g,r,h,x,y,z,m)=>part(g,cylG,m,[x,y,z],[r,h,r]);
 function beam(g,a,b,r,m=M.timber){const A=new T.Vector3(...a),B=new T.Vector3(...b),v=B.clone().sub(A),o=part(g,boxG,m,A.clone().add(B).multiplyScalar(.5).toArray(),[r,v.length(),r]);o.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),v.normalize());return o;}
 // Group static pieces by shared geometry/material; every extra plank is not a draw call.
 function batch(g){g.updateMatrixWorld(true);const groups=new Map();g.traverse(o=>{if(!o.isMesh)return;const key=o.geometry.uuid+o.material.uuid;if(!groups.has(key))groups.set(key,{geo:o.geometry,mat:o.material,matrices:[]});groups.get(key).matrices.push(o.matrixWorld.clone());});const out=new T.Group();for(const b of groups.values()){const mesh=new T.InstancedMesh(b.geo,b.mat,b.matrices.length);b.matrices.forEach((v,i)=>mesh.setMatrixAt(i,v));mesh.castShadow=true;mesh.receiveShadow=true;mesh.computeBoundingSphere();out.add(mesh);}return out;}
 function barrel(g,x,z){cyl(g,.32,.78,x,.39,z,M.wood);for(const y of [.15,.63])cyl(g,.335,.06,x,y,z,M.iron);}
 function roof(g,w,d,y,rise,material){const angle=Math.atan2(rise,w/2),len=Math.hypot(w/2,rise)+.45;for(const sign of [-1,1])box(g,len,.24,d+.65,sign*w/4,y+rise/2,0,material,[0,0,-sign*angle]);box(g,.2,.19,d+.8,0,y+rise+.12,0,M.timber);}
 function home(variant=0,large=false){const g=new T.Group(),w=large?9:6,d=large?11:8,h=large?3.7:[2.9,2.65,3.15,2.8][variant],rise=large?2.9:[2.5,2.8,2.4,2.7][variant],wall=[M.plaster,M.ochre,M.lime,M.plaster][variant];
  box(g,w+.3,.5,d+.3,0,.25,0,M.stone);box(g,w,h,d,0,.5+h/2,0,wall);const y=h+.5;
  const shape=new T.Shape();shape.moveTo(-w/2,0);shape.lineTo(w/2,0);shape.lineTo(0,rise);shape.closePath();const tri=new T.ExtrudeGeometry(shape,{depth:d,bevelEnabled:false});part(g,tri,wall,[0,y,-d/2],[1,1,1]);roof(g,w,d,y,rise,variant%2?M.thatch:M.tile);
  for(const s of [-1,1]){const z=s*(d/2+.02);for(const x of [-w/2,0,w/2])box(g,.16,h,.16,x,.5+h/2,z,M.timber);for(const yy of [.58,y-.08])box(g,w,.16,.17,0,yy,z,M.timber);beam(g,[-w/2,y,z],[0,y+rise,z],.17);beam(g,[w/2,y,z],[0,y+rise,z],.17);box(g,.15,rise,.17,0,y+rise/2,z,M.timber);for(const x of [-w*.29,w*.29]){box(g,.95,.97,.15,x,1.95,z,M.timber);box(g,.69,.71,.18,x,1.95,z+s*.04,M.dark);box(g,.055,.72,.19,x,1.95,z+s*.1,M.wood);box(g,.7,.055,.19,x,1.95,z+s*.1,M.wood);box(g,1.05,.1,.32,x,1.44,z+s*.12,M.wood);box(g,.28,.8,.1,x+.62,1.95,z+s*.06,M.wood);if(variant%2===0)beam(g,[x-.7,.7,z],[x+.7,1.4,z],.10);}}
  for(const s of [-1,1]){const x=s*(w/2+.02);for(const z of [-d/2,0,d/2])box(g,.17,h,.15,x,.5+h/2,z,M.timber);for(const yy of [.57,y-.08])box(g,.18,.16,d,x,yy,0,M.timber);for(const z of [-d/4,d/4]){box(g,.17,.92,.95,x,1.98,z,M.timber);box(g,.18,.68,.71,x+s*.04,1.98,z,M.dark);box(g,.2,.7,.055,x+s*.10,1.98,z,M.wood);beam(g,[x,.75,z-1.6],[x,2.35,z-.55],.13);}}
  box(g,1.24,2.12,.15,0,1.5,d/2+.08,M.wood);for(let i=0;i<5;i++)box(g,.022,2,.03,-.48+i*.24,1.5,d/2+.17,M.timber);for(const yy of [.8,2.1])box(g,1.1,.07,.07,0,yy,d/2+.21,M.iron);box(g,.12,.12,.09,.4,1.45,d/2+.24,M.iron);box(g,1.45,.2,.65,0,.25,d/2+.2,M.stone);
  const cx=w*.25,cz=-d*.24;box(g,.75,2,.8,cx,y+rise*.73,cz,M.stone);box(g,.92,.15,.96,cx,y+rise*.73+1,cz,M.stone);
  box(g,.18,.32,.22,-.91,2.04,d/2+.25,M.iron);box(g,.11,.21,.23,-.91,2.05,d/2+.27,M.light);
  // Small clutter remains inside the building's reserved edge, not in the path.
  barrel(g,w/2-.65,d/2+.22);box(g,.75,.62,.7,-w/2+.55,.53,d/2+.13,M.wood);return batch(g);
 }
 function watchtower(){const g=new T.Group();for(const x of [-1.6,1.6])for(const z of [-1.6,1.6]){box(g,.3,5.1,.3,x,2.55,z,M.timber);box(g,.55,.42,.55,x,.21,z,M.stone);}for(const s of [-1,1]){beam(g,[-1.6,.5,s*1.6],[1.6,4.6,s*1.6],.2);beam(g,[s*1.6,.5,-1.6],[s*1.6,4.6,1.6],.2);for(let i=0;i<12;i++){box(g,.24,.86,.14,-1.8+i*.325,5.5,s*1.9,M.wood);box(g,.14,.86,.24,s*1.9,5.5,-1.8+i*.325,M.wood);}box(g,4,.14,.18,0,5.95,s*1.9,M.timber);box(g,.18,.14,4,s*1.9,5.95,0,M.timber);}box(g,4.1,.22,4.1,0,5,0,M.wood);for(const x of [-1.7,1.7])for(const z of [-1.7,1.7])box(g,.18,1.9,.18,x,6.1,z,M.timber);roof(g,4.4,4.2,6.85,1.3,M.thatch);for(let i=0;i<12;i++)box(g,.7,.09,.15,0,.35+i*.4,1.6,M.wood);for(const x of [-.4,.4])box(g,.11,4.9,.12,x,2.45,1.6,M.timber);return batch(g);}
 function wall(){const g=new T.Group();for(let i=0;i<9;i++){const x=-1.78+i*.445,h=2.65+Math.sin(i*3.1)*.08;cyl(g,.225,h,x,h/2,0,M.wood);part(g,coneG,M.timber,[x,h+.22,0],[.225,.44,.225]);}for(const y of [1.0,2.05])box(g,4,.16,.2,0,y,.27,M.timber);return batch(g);}
 const templates={house:[0,1,2,3].map(v=>home(v)),hall:home(0,true),tower:watchtower(),wall:wall()};
 function model(type,variant=0){return (type==='house'?templates.house[variant%4]:templates[type]).clone(true);}
 function disposeModel(g){g.traverse(o=>{if(o.isInstancedMesh)o.dispose();});g.removeFromParent();}

 // A single painted ground eliminates floating strips and hard road intersections.
 const size=1536,groundCanvas=document.createElement('canvas');groundCanvas.width=groundCanvas.height=size;const ctx=groundCanvas.getContext('2d'),pixels=ctx.createImageData(size,size);
 function hash(x,z){let n=Math.imul(x,374761393)+Math.imul(z,668265263);n=Math.imul(n^(n>>>13),1274126177);return ((n^(n>>>16))>>>0)/4294967296;}
 function noise(x,z){const ix=Math.floor(x),iz=Math.floor(z),fx=x-ix,fz=z-iz,u=fx*fx*(3-2*fx),v=fz*fz*(3-2*fz);return (hash(ix,iz)*(1-u)+hash(ix+1,iz)*u)*(1-v)+(hash(ix,iz+1)*(1-u)+hash(ix+1,iz+1)*u)*v;}
 for(let z=0;z<size;z++)for(let x=0;x<size;x++){const i=(z*size+x)*4,n=noise(x/143,z/143)*.55+noise(x/39,z/39)*.3+noise(x/9,z/9)*.15,grain=(rng()-.5)*16;pixels.data[i]=55+46*n+grain;pixels.data[i+1]=65+47*n+grain;pixels.data[i+2]=35+27*n+grain;pixels.data[i+3]=255;}ctx.putImageData(pixels,0,0);
 const scale=size/256,p=(v)=>(v+128)*scale;
 function dirtPatch(x,z,r,alpha=.55){const grad=ctx.createRadialGradient(p(x),p(z),r*.15*scale,p(x),p(z),r*scale);grad.addColorStop(0,`rgba(120,105,77,${alpha})`);grad.addColorStop(.6,`rgba(116,102,75,${alpha*.65})`);grad.addColorStop(1,'rgba(116,102,75,0)');ctx.fillStyle=grad;ctx.fillRect(p(x-r),p(z-r),r*2*scale,r*2*scale);}
 function stroke(points,width,color){ctx.lineCap='round';ctx.lineJoin='round';ctx.strokeStyle=color;ctx.lineWidth=width*scale;ctx.beginPath();points.forEach((v,i)=>i?ctx.lineTo(p(v[0]),p(v[1])):ctx.moveTo(p(v[0]),p(v[1])));ctx.stroke();}
 function yard(o){if(o.type==='wall'||o.type==='tower')return;dirtPatch(o.x,o.z,7,.6);const t=TYPES[o.type],door=[o.x+Math.sin(o.a)*(t.d/2+.3),o.z+Math.cos(o.a)*(t.d/2+.3)];let best=null,dd=Infinity;for(const road of ROADS)for(const pt of road.p){const d=Math.hypot(pt[0]-door[0],pt[1]-door[1]);if(d<dd){best=pt;dd=d;}}if(dd<14){stroke([door,best],2.1,'#92806822');stroke([door,best],1.2,'#907d5c66');}}
 START.forEach(yard);dirtPatch(-7,5,4,.8);
 for(const f of FIELDS){ctx.save();ctx.translate(p(f.x),p(f.z));ctx.rotate(-f.a);ctx.fillStyle='#675a3f';ctx.fillRect(-f.w*scale/2,-f.d*scale/2,f.w*scale,f.d*scale);for(let i=0;i<13;i++){ctx.fillStyle=i%2?'#7b6d4a':'#514c36';ctx.fillRect((-f.w/2+i*f.w/13)*scale,-f.d*scale/2,f.w/22*scale,f.d*scale);}ctx.restore();}
 for(const road of ROADS){for(let j=12;j>=0;j--)stroke(road.p,road.width+j*.15,`rgba(133,118,88,${j===0?.34:.045})`);stroke(road.p,road.width*.62,'rgba(150,133,103,.13)');}
 // Earth/grass variation along verges, without opaque geometric edging.
 for(let i=0;i<2500;i++){const road=ROADS[i%2],pt=road.p[Math.floor(rng()*road.p.length)],x=pt[0]+rr(-4,4),z=pt[1]+rr(-4,4);ctx.fillStyle=rng()>.5?'#3e4c2835':'#b8a47a25';ctx.fillRect(p(x),p(z),rr(1,3),rr(1,3));}
 const base=ctx.getImageData(0,0,size,size),groundTex=new T.CanvasTexture(groundCanvas);groundTex.colorSpace=T.SRGBColorSpace;groundTex.anisotropy=8;groundTex.flipY=true;
 const bump=surface('soil');bump.colorSpace=T.NoColorSpace;bump.wrapS=bump.wrapT=T.RepeatWrapping;bump.repeat.set(100,100);
 const groundMat=mat(0xffffff,groundTex,{bumpMap:bump,bumpScale:.035});const land=new T.PlaneGeometry(256,256,144,144);land.rotateX(-Math.PI/2);const lp=land.attributes.position;for(let i=0;i<lp.count;i++)lp.setY(i,height(lp.getX(i),lp.getZ(i)));land.computeVertexNormals();const ground=new T.Mesh(land,groundMat);ground.receiveShadow=true;scene.add(ground);
 function refreshGround(built){ctx.putImageData(base,0,0);built.forEach(yard);groundTex.needsUpdate=true;}

 // Leaf cards have irregular silhouettes rather than solid polygon balloons.
 const leafMap=tex(128,(g,n)=>{for(let i=0;i<200;i++){const a=rr(0,Math.PI*2),r=Math.sqrt(rng())*.45*n,x=n/2+Math.cos(a)*r,y=n/2+Math.sin(a)*r*.85;g.fillStyle=`hsl(${rr(70,98)},${rr(22,39)}%,${rr(24,49)}%)`;g.beginPath();g.ellipse(x,y,rr(4,9),rr(2,5),rr(0,6.28),0,Math.PI*2);g.fill();}});
 M.leaf=mat(0xd8dda8,leafMap,{alphaTest:.45,side:T.DoubleSide});
 const grove=new T.Group(),trees=[];for(let i=0;i<150;i++){let x,z,tries=0;do{x=rr(-98,98);z=rr(-105,88);tries++;}while(tries<100&&(Math.hypot(x,z)<35||roadDistance(x,z)<4||FIELDS.some(f=>Math.abs(x-f.x)<10&&Math.abs(z-f.z)<12)||trees.some(t=>Math.hypot(t.x-x,t.z-z)<4)));if(tries>=100)continue;const y=height(x,z),h=rr(8,14),r=h*.25;trees.push({x,z});cyl(grove,.17+h*.012,h*.59,x,y+h*.295,z,M.timber);
  for(let j=0;j<6;j++){const a=j*2.4+rr(0,.3),end=[x+Math.sin(a)*r*.7,y+h*(.46+j*.055),z+Math.cos(a)*r*.7];beam(grove,[x,y+h*.28,z],end,.13,M.timber);}
  for(let j=0;j<36;j++){const a=rr(0,6.28),rad=Math.sqrt(rng())*r,cx=x+Math.sin(a)*rad,cz=z+Math.cos(a)*rad,cy=y+h*.57+rr(-h*.17,h*.22);part(grove,cardG,M.leaf,[cx,cy,cz],[rr(2.1,3.7),rr(2,3.1),1],[rr(-1.3,1.3),rr(0,6.28),rr(-.4,.4)]);}}
 const forest=batch(grove);scene.add(forest);
 const rocks=new T.Group();for(let i=0;i<70;i++){const x=rr(-96,96),z=rr(-96,96);if(Math.hypot(x,z)<41||roadDistance(x,z)<2)continue;part(rocks,ballG,M.stone,[x,height(x,z)+.3,z],[rr(.4,1.7),rr(.25,.85),rr(.5,1.6)],[rr(0,1),rr(0,6),0]);}scene.add(batch(rocks));
 const bladeGeo=new T.BufferGeometry();bladeGeo.setAttribute('position',new T.Float32BufferAttribute([-.07,0,0,.07,0,0,.05,.42,.015,0,0,-.07,0,0,.07,.015,.32,.04],3));bladeGeo.computeVertexNormals();M.grass.side=T.DoubleSide;const blades=new T.InstancedMesh(bladeGeo,M.grass,6000),temp=new T.Object3D();let n=0;for(let i=0;i<9000&&n<6000;i++){const x=rr(-68,68),z=rr(-65,65);if(roadDistance(x,z)<1.2||FIELDS.some(f=>Math.abs(x-f.x)<8&&Math.abs(z-f.z)<10)||START.some(o=>Math.abs(x-o.x)<TYPES[o.type].w/2+1.6&&Math.abs(z-o.z)<TYPES[o.type].d/2+1.6))continue;temp.position.set(x,height(x,z)+.02,z);temp.rotation.y=rr(0,6.28);temp.scale.setScalar(rr(.65,1.5));temp.updateMatrix();blades.setMatrixAt(n++,temp.matrix);}blades.count=n;blades.receiveShadow=true;blades.computeBoundingSphere();scene.add(blades);
 const crops=new T.Group();for(const f of FIELDS){for(let row=0;row<13;row++)for(let j=0;j<30;j++){const x=f.x-f.w/2+.4+row*.88+rr(-.11,.11),z=f.z-f.d/2+.3+j*.48;part(crops,coneG,M.wheat,[x,.52,z],[.12,.38,.12],[0,rr(0,3),.12]);box(crops,.028,.5,.028,x,.25,z,M.crop);}}
 const harvest=batch(crops);scene.add(harvest);
 // Kitchen gardens and a central well make buildings feel inhabited.
 const details=new T.Group();for(const o of START.filter(o=>o.type==='house')){const side=o.x<0?-1:1,xx=o.x+side*4.5;for(let j=0;j<5;j++){const z=o.z-3.5+j*1.35;if(roadDistance(xx,z)>.8){box(details,.09,.85,.1,xx,.425,z,M.wood);if(j<4)for(const y of [.33,.68])box(details,.07,.08,1.4,xx,y,z+.67,M.timber);}}}
 for(let i=0;i<14;i++){const a=i/14*Math.PI*2;box(details,.4,.85,.26,-7+Math.sin(a)*.95,.425,5+Math.cos(a)*.95,M.stone,[0,a,0]);}cyl(details,.77,.03,-7,.16,5,M.dark);for(const x of [-8.15,-5.85])box(details,.19,2.65,.19,x,1.32,5,M.timber);const wr=new T.Group();roof(wr,3.1,2.6,2.7,.75,M.thatch);wr.position.set(-7,0,5);details.add(wr);beam(details,[-8.15,2,5],[-5.85,2,5],.15);box(details,.03,1.2,.03,-7,1.45,5,M.wood);
 for(let i=0;i<8;i++){const log=cyl(details,.18,2.2,-17+(i%4)*.36,.26+Math.floor(i/4)*.32,-19,M.wood);log.rotation.z=Math.PI/2;}
 scene.add(batch(details));

 function person(i){const g=new T.Group(),body=new T.Group(),cloth=M.cloth[i%3];cyl(body,.19,.56,0,1.03,0,cloth);part(body,ballG,M.skin,[0,1.55,0],[.12,.16,.12]);cyl(body,.19,.065,0,1.72,0,M.timber);cyl(body,.12,.10,0,1.72,0,M.wood);const torso=batch(body);g.add(torso);const limbs=[];for(const s of [-1,1]){const leg=new T.Group();leg.position.set(s*.105,.78,0);box(leg,.13,.61,.16,0,-.305,0,M.pants);box(leg,.15,.13,.27,0,-.70,.045,M.dark);g.add(leg);limbs.push(leg);}for(const s of [-1,1]){const arm=new T.Group();arm.position.set(s*.23,1.25,0);box(arm,.115,.39,.12,0,-.19,0,cloth);part(arm,ballG,M.skin,[0,-.41,0],[.065,.08,.065]);g.add(arm);limbs.push(arm);}scene.add(g);return {g,limbs,t:rr(0,1),dir:i%2?1:-1,route:ROADS[i%2].p,speed:rr(.006,.010),phase:rr(0,6.28)};}
 const people=Array.from({length:12},(_,i)=>person(i));
 const smokeTex=tex(64,(g,n)=>{const a=g.createRadialGradient(n/2,n/2,0,n/2,n/2,n/2);a.addColorStop(0,'#e1e1d066');a.addColorStop(1,'#e1e1d000');g.fillStyle=a;g.fillRect(0,0,n,n);});const smokeMat=new T.SpriteMaterial({map:smokeTex,transparent:true,opacity:.27,depthWrite:false,color:0xbfc6bf});const smoke=[];for(let i=0;i<9;i++){const s=new T.Sprite(smokeMat);scene.add(s);smoke.push(s);}
 function update(dt,time){for(const v of people){v.t+=dt*v.speed*v.dir;if(v.t>1){v.t=1;v.dir=-1;}if(v.t<0){v.t=0;v.dir=1;}const f=v.t*(v.route.length-1),idx=Math.min(v.route.length-2,Math.floor(f)),a=v.route[idx],b=v.route[idx+1],t=f-idx,x=a[0]+(b[0]-a[0])*t,z=a[1]+(b[1]-a[1])*t;v.g.position.set(x,height(x,z)+.04,z);v.g.rotation.y=Math.atan2((b[0]-a[0])*v.dir,(b[1]-a[1])*v.dir);v.limbs.forEach((l,i)=>l.rotation.x=Math.sin(time*5+v.phase+(i%2)*Math.PI)*.33*(i>1?-.7:1));}for(let i=0;i<smoke.length;i++){const t=(time*.16+i/9)%1,s=smoke[i];s.position.set(-10.9+t*2.6,8+t*4.5,-15.7+t*.7);s.scale.setScalar(.6+t*2.2);}}
 function quality(level){const low=level==='low';blades.visible=!low;smoke.forEach(s=>s.visible=!low);}
 update(0,0);return {ground,trees,model,disposeModel,refreshGround,update,quality,templates};
}
