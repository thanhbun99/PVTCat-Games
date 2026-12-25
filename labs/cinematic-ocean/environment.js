import * as T from 'three/webgpu';

// Deterministic generated normal map, no external art downloads.
export function waterNormals(){
  const n=256,bytes=new Uint8Array(n*n*4),tau=Math.PI*2;
  const waves=[[5,3,.22,.1],[-3,7,.17,1.3],[11,8,.09,2.1],[-13,5,.075,4.0],[23,17,.035,3.0],[37,-11,.018,1.5],[1,2,.25,2.8]];
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    let dx=0,dy=0;
    for(const [a,b,h,p] of waves){const c=Math.cos(tau*(a*x+b*y)/n+p)*h;const l=Math.hypot(a,b);dx+=c*a/l;dy+=c*b/l;}
    const inv=1/Math.hypot(dx,dy,1),i=(y*n+x)*4;
    bytes[i]=Math.round(127.5*(1+dx*inv));bytes[i+1]=Math.round(127.5*(1+dy*inv));bytes[i+2]=Math.round(127.5*(1+inv));bytes[i+3]=255;
  }
  const t=new T.DataTexture(bytes,n,n,T.RGBAFormat,T.UnsignedByteType);t.wrapS=t.wrapT=T.RepeatWrapping;t.magFilter=T.LinearFilter;t.minFilter=T.LinearMipmapLinearFilter;t.generateMipmaps=true;t.colorSpace=T.NoColorSpace;t.needsUpdate=true;return t;
}
const tau=Math.PI*2;
function rng(seed){return()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};}
const green=new T.Color('#47734a'),light=new T.Color('#83994e'),sand=new T.Color('#cabb91'),rock=new T.Color('#777971');
function land(r,h,seed){
  const n=80,m=24,v=[],colors=[],idx=[];
  const profile=a=>r*(1+.10*Math.sin(3*a+seed)+.08*Math.sin(5*a-seed*.6));
  const elevation=(q,a)=>-.16+Math.pow(Math.max(0,1-q),.85)*h*(.76+.18*Math.cos(2*a+seed)+.13*Math.sin(5*a-seed)*q)+.3*Math.sin(q*24+a*5)*Math.sin(Math.PI*q);
  for(let j=0;j<=m;j++)for(let i=0;i<n;i++){
    const q=.003+(1.025-.003)*j/m,a=tau*i/n,rr=q*profile(a),y=elevation(q,a);
    v.push(Math.cos(a)*rr,y,Math.sin(a)*rr);
    const blend=T.MathUtils.smoothstep(q,.68,.94),cliff=T.MathUtils.smoothstep(Math.sin(a*3+seed)*.5+.5,.60,.92)*(1-T.MathUtils.smoothstep(q,.69,.88));
    const c=green.clone().lerp(light,.35+.32*Math.sin(a*4+q*19)).lerp(rock,cliff*.9).lerp(sand,blend);
    c.multiplyScalar(.94+.09*Math.sin(i*3.1+j*2.7));colors.push(c.r,c.g,c.b);
  }
  for(let j=0;j<m;j++)for(let i=0;i<n;i++){const a=j*n+i,b=j*n+(i+1)%n,c=a+n,d=b+n;idx.push(a,b,c,b,d,c);}
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(v,3));g.setAttribute('color',new T.Float32BufferAttribute(colors,3));g.setIndex(idx);g.computeVertexNormals();
  return {g,profile,elevation};
}
export function createCoast(scene){
  const root=new T.Group();scene.add(root);
  const landMat=new T.MeshStandardMaterial({vertexColors:true,roughness:.96});
  const foliage=new T.MeshStandardMaterial({color:'#487c40',roughness:1});
  const bark=new T.MeshStandardMaterial({color:'#785c3d',roughness:.9});
  const stoneMat=new T.MeshStandardMaterial({color:'#80827a',roughness:.94});
  const leaves=[],trunks=[],rocks=[],far=new T.Group();root.add(far);
  const set=[[-34,-26,20,12],[30,-47,24,17],[-70,-66,18,10],[76,-83,30,20],[-110,-115,34,21],[14,-145,27,16],[125,-145,38,25]];
  const dummy=new T.Object3D();
  for(let j=0;j<set.length;j++){
    const [x,z,r,h]=set[j],shape=land(r,h,j+4),m=new T.Mesh(shape.g,landMat);m.position.set(x,0,z);m.castShadow=j<3;m.receiveShadow=true;(j<4?root:far).add(m);
    if(j>=4)continue;
    const random=rng(j+773);
    for(let i=0;i<95;i++){
      const a=random()*tau,q=.18+random()*.62,rr=q*shape.profile(a),px=x+Math.cos(a)*rr,pz=z+Math.sin(a)*rr,y=shape.elevation(q,a),height=1.6+random()*2;
      if(y<.45)continue;
      dummy.position.set(px,y+height*.48,pz);dummy.scale.set(.12,height,.12);dummy.rotation.set(.05,random()*tau,.08);dummy.updateMatrix();trunks.push(dummy.matrix.clone());
      for(let k=0;k<3;k++){
        dummy.position.set(px+(k-1)*height*.20,y+height*(.84+k*.13),pz+Math.sin(k*2)*height*.18);dummy.scale.set(height*(.42+.06*random()),height*.48,height*.43);dummy.rotation.set(0,random()*tau,0);dummy.updateMatrix();leaves.push(dummy.matrix.clone());
      }
    }
    for(let i=0;i<25;i++){
      const a=random()*tau,q=.80+random()*.13,rr=q*shape.profile(a),y=shape.elevation(q,a);
      dummy.position.set(x+Math.cos(a)*rr,y+.4,z+Math.sin(a)*rr);dummy.scale.set(.65+random()*1.5,.4+random()*1.25,.7+random()*1.4);dummy.rotation.set(0,random()*tau,random()*.3);dummy.updateMatrix();rocks.push(dummy.matrix.clone());
    }
  }
  function batch(g,m,list){const b=new T.InstancedMesh(g,m,list.length);list.forEach((v,i)=>b.setMatrixAt(i,v));b.instanceMatrix.needsUpdate=true;b.castShadow=true;b.receiveShadow=true;b.computeBoundingSphere();root.add(b);return b;}
  const forest=batch(new T.IcosahedronGeometry(1,1),foliage,leaves),wood=batch(new T.CylinderGeometry(.7,1,1,7),bark,trunks),boulders=batch(new T.DodecahedronGeometry(1,0),stoneMat,rocks);
  return {setQuality(q){forest.count=Math.floor(leaves.length*(q==='low'?.55:1));wood.count=Math.floor(trunks.length*(q==='low'?.55:1));boulders.count=Math.floor(rocks.length*(q==='low'?.6:1));far.visible=q!=='low';}};
}
