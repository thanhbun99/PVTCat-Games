import * as T from 'three/webgpu';
import { surfaceSet } from './surfaces.js?v=0.8.0';

// Periodic, non-directional multi-octave value noise. All layers are baked
// once, with smooth gradients, rather than a few repeating sine stripes.
function noiseField(n,seed){
  let state=seed>>>0;
  const random=()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return state/4294967296;};
  const layers=[4,8,16,32,64].map((s,i)=>({s,a:Float32Array.from({length:s*s},random),w:[.34,.27,.20,.13,.06][i]}));
  const values=new Float32Array(n*n);
  // Precompute interpolation coordinates for each octave. No closures,
  // modulo, floor, or reduction inside the inner pixel loop.
  for(const {s,a,w} of layers){
    const i0=new Int32Array(n),i1=new Int32Array(n),blend=new Float64Array(n);
    for(let i=0;i<n;i++){const f=i*s/n,k=Math.floor(f),u=f-k;i0[i]=k;i1[i]=(k+1)%s;blend[i]=u*u*(3-2*u);}
    for(let y=0;y<n;y++){
      const row0=i0[y]*s,row1=i1[y]*s,b=blend[y];
      for(let x=0;x<n;x++){
        const u=blend[x],a0=a[row0+i0[x]]*(1-u)+a[row0+i1[x]]*u,a1=a[row1+i0[x]]*(1-u)+a[row1+i1[x]]*u;
        values[y*n+x]+=((a0*(1-b)+a1*b)*w);
      }
    }
  }
  return values;
}
function dataTexture(bytes,n){
  const t=new T.DataTexture(bytes,n,n,T.RGBAFormat,T.UnsignedByteType);t.wrapS=t.wrapT=T.RepeatWrapping;t.magFilter=T.LinearFilter;t.minFilter=T.LinearMipmapLinearFilter;t.generateMipmaps=true;t.colorSpace=T.NoColorSpace;t.needsUpdate=true;return t;
}
export function waterNormals(){
  const n=256,field=noiseField(n,6519),bytes=new Uint8Array(n*n*4);
  const at=(x,y)=>field[((y+n)%n)*n+(x+n)%n];
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    const dx=(at(x-1,y)-at(x+1,y))*7.5,dy=(at(x,y-1)-at(x,y+1))*7.5,inv=1/Math.hypot(dx,dy,1),i=(y*n+x)*4;
    bytes[i]=Math.round(127.5*(1+dx*inv));bytes[i+1]=Math.round(127.5*(1+dy*inv));bytes[i+2]=Math.round(127.5*(1+inv));bytes[i+3]=255;
  }
  return dataTexture(bytes,n);
}
export function foamNoise(){
  const n=256,a=noiseField(n,8821),b=noiseField(n,1917),bytes=new Uint8Array(n*n*4);
  for(let i=0;i<n*n;i++){bytes[4*i]=Math.round(a[i]*255);bytes[4*i+1]=Math.round(b[i]*255);bytes[4*i+2]=Math.round(Math.abs(a[i]-b[i])*255);bytes[4*i+3]=255;}
  return dataTexture(bytes,n);
}
const tau=Math.PI*2;
function rng(seed){return()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};}
const green=new T.Color('#345b36'),light=new T.Color('#627b47'),sand=new T.Color('#c7af86'),rock=new T.Color('#676c62');
export const COASTS=[[-34,-26,20,12],[30,-47,24,17],[-70,-66,18,10],[76,-83,30,20],[-110,-115,34,21],[14,-145,27,16],[125,-145,38,25]];
export const coastRadius=(r,seed,a)=>r*(1+.10*Math.sin(3*a+seed)+.08*Math.sin(5*a-seed*.6)+.035*Math.sin(9*a+seed));
function land(r,h,seed){
  const n=104,m=36,v=[],colors=[],uv=[],idx=[];
  const profile=a=>coastRadius(r,seed,a);
  const elevation=(q,a)=>{
    const inland=Math.max(0,1-q),beach=T.MathUtils.smoothstep(q,.71,.99);
    const crown=T.MathUtils.smoothstep(q,0,.30);
    const ridge=(.7*Math.sin(q*21+a*5)+.28*Math.sin(q*37-a*11))*Math.sin(Math.PI*q);
    const shoulders=.82+.17*Math.cos(2*a+seed)*crown+.13*Math.sin(5*a-seed)*q;
    const mountain=Math.pow(Math.max(0,1-q*q),1.25)*h*shoulders;
    return -.27+(mountain+ridge)*(1-beach*.87)*T.MathUtils.smoothstep(inland,0,.13);
  };
  for(let j=0;j<=m;j++)for(let i=0;i<n;i++){
    const q=.003+(1.025-.003)*j/m,a=tau*i/n,rr=q*profile(a),y=elevation(q,a);
    v.push(Math.cos(a)*rr,y,Math.sin(a)*rr);uv.push(Math.cos(a)*rr*.23,Math.sin(a)*rr*.23);
    const blend=T.MathUtils.smoothstep(q,.70,.95),cliff=T.MathUtils.smoothstep(Math.sin(a*3+seed+.4*Math.sin(q*14))*.5+.5,.48,.86)*(1-T.MathUtils.smoothstep(q,.69,.89));
    const patch=.45+.25*Math.sin(a*4+q*19)+.17*Math.cos(a*7-q*23);
    const c=green.clone().lerp(light,patch).lerp(rock,cliff*.75).lerp(sand,blend);
    c.multiplyScalar(.94+.09*Math.sin(i*3.1+j*2.7));colors.push(c.r,c.g,c.b);
  }
  for(let j=0;j<m;j++)for(let i=0;i<n;i++){const a=j*n+i,b=j*n+(i+1)%n,c=a+n,d=b+n;idx.push(a,b,c,b,d,c);}
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(v,3));g.setAttribute('color',new T.Float32BufferAttribute(colors,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(idx);g.computeVertexNormals();
  return {g,profile,elevation};
}
export function createCoast(scene){
  const root=new T.Group();scene.add(root);
  const landMat=new T.MeshStandardMaterial({vertexColors:true,roughness:1,...surfaceSet('ground'),normalScale:new T.Vector2(.32,.32)});
  const foliage=new T.MeshStandardMaterial({color:'#487c40',roughness:1});
  const bark=new T.MeshStandardMaterial({color:'#785c3d',roughness:.9});
  const stoneMat=new T.MeshStandardMaterial({color:'#777c72',roughness:.94,normalScale:new T.Vector2(.55,.55)});
  const leaves=[],leafColors=[],trunks=[],rocks=[],palms=[],far=new T.Group();root.add(far);
  const set=COASTS;
  const dummy=new T.Object3D();
  for(let j=0;j<set.length;j++){
    const [x,z,r,h]=set[j],shape=land(r,h,j+4),m=new T.Mesh(shape.g,landMat);m.position.set(x,0,z);m.castShadow=j<3;m.receiveShadow=true;(j<4?root:far).add(m);
    if(j>=4)continue;
    const random=rng(j+773);
    for(let i=0;i<112;i++){
      const a=random()*tau,q=.18+random()*.62,rr=q*shape.profile(a),px=x+Math.cos(a)*rr,pz=z+Math.sin(a)*rr,y=shape.elevation(q,a),height=1.6+random()*2;
      if(y<.45)continue;
      if(i%5===0){
        dummy.position.set(px,y,pz);dummy.scale.set(height*.50,height*.55,height*.50);dummy.rotation.set(0,random()*tau,0);dummy.updateMatrix();palms.push(dummy.matrix.clone());continue;
      }
      dummy.position.set(px,y+height*.48,pz);dummy.scale.set(.12,height,.12);dummy.rotation.set(.05,random()*tau,.08);dummy.updateMatrix();trunks.push(dummy.matrix.clone());
      for(let k=0;k<4;k++){
        const a2=k*2.39+random()*.45;
        dummy.position.set(px+Math.cos(a2)*height*.26,y+height*(.90+k*.09),pz+Math.sin(a2)*height*.26);
        dummy.scale.set(height*(.32+.13*random()),height*(.31+.12*random()),height*(.32+.12*random()));dummy.rotation.set(0,random()*tau,.2);dummy.updateMatrix();leaves.push(dummy.matrix.clone());
        leafColors.push(new T.Color().setHSL(.24+random()*.075,.35+random()*.19,.28+random()*.12,T.SRGBColorSpace));
      }
    }
    for(let i=0;i<25;i++){
      const a=random()*tau,q=.80+random()*.13,rr=q*shape.profile(a),y=shape.elevation(q,a);
      dummy.position.set(x+Math.cos(a)*rr,y+.4,z+Math.sin(a)*rr);dummy.scale.set(.65+random()*1.5,.4+random()*1.25,.7+random()*1.4);dummy.rotation.set(0,random()*tau,random()*.3);dummy.updateMatrix();rocks.push(dummy.matrix.clone());
    }
  }
  function batch(g,m,list){const b=new T.InstancedMesh(g,m,list.length);list.forEach((v,i)=>b.setMatrixAt(i,v));b.instanceMatrix.needsUpdate=true;b.castShadow=true;b.receiveShadow=true;b.computeBoundingSphere();root.add(b);return b;}
  const crown=new T.IcosahedronGeometry(1,2),cp=crown.attributes.position;
  for(let i=0;i<cp.count;i++){const x=cp.getX(i),y=cp.getY(i),z=cp.getZ(i),scale=1+.09*Math.sin(x*11+y*7+z*13)+.045*Math.cos(x*21-z*17);cp.setXYZ(i,x*scale,y*scale,z*scale);}
  crown.computeVertexNormals();
  const forest=batch(crown,new T.MeshStandardMaterial({color:0xffffff,roughness:.98}),leaves);
  leafColors.forEach((c,i)=>forest.setColorAt(i,c));forest.instanceColor.needsUpdate=true;
  const stoneGeo=new T.DodecahedronGeometry(1,1),sp=stoneGeo.attributes.position;
  for(let i=0;i<sp.count;i++){const x=sp.getX(i),y=sp.getY(i),z=sp.getZ(i),k=1+.14*Math.sin(x*11+y*7-z*5)+.09*Math.cos(z*17+x*9);sp.setXYZ(i,x*k,y*k,z*k);}
  sp.needsUpdate=true;stoneGeo.computeVertexNormals();
  const wood=batch(new T.CylinderGeometry(.7,1,1,7),bark,trunks),boulders=batch(stoneGeo,stoneMat,rocks);
  const palmRoot=new T.Group();root.add(palmRoot);
  const palmStem=new T.CylinderGeometry(.075,.13,2.8,8).translate(0,1.4,0);
  const palmLeaf=(()=>{
    const v=[],idx=[];
    for(let i=0;i<=12;i++){const t=i/12,w=.26*Math.sin(Math.PI*t)*(.95-.3*t),y=2.76+.58*Math.sin(Math.PI*t)-.55*t*t,z=t*1.85;v.push(-w,y-.06,z,0,y+.045,z,w,y-.06,z);}
    for(let i=0;i<12;i++)for(let j=0;j<2;j++){const a=i*3+j;idx.push(a,a+3,a+1,a+1,a+3,a+4);}
    const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(v,3));g.setIndex(idx);g.computeVertexNormals();return g;
  })();
  const palmTrunks=batch(palmStem,bark,palms),fronds=[];
  const spin=new T.Matrix4();for(const matrix of palms)for(let i=0;i<8;i++){spin.makeRotationY(i*tau/8);fronds.push(matrix.clone().multiply(spin));}
  const palmCanopy=batch(palmLeaf,new T.MeshStandardMaterial({color:0x5b8943,roughness:1,side:T.DoubleSide}),fronds);
  return {usePhotoRock(maps){Object.assign(stoneMat,maps||{map:null,normalMap:null,roughnessMap:null});stoneMat.color.set(maps?0xffffff:0x777c72);stoneMat.roughness=maps?1:.94;stoneMat.needsUpdate=true;return !!maps;},setQuality(q){
    const ratio=q==='low'?.45:q==='medium'?.76:1;
    forest.count=Math.floor(leaves.length*ratio/4)*4;wood.count=Math.floor(trunks.length*ratio);boulders.count=Math.floor(rocks.length*(q==='low'?.6:1));palmTrunks.count=Math.floor(palms.length*ratio);palmCanopy.count=palmTrunks.count*8;far.visible=q!=='low';
  }};
}
