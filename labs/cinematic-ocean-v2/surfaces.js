import * as T from 'three/webgpu';

// Small, repeatable PBR textures generated locally. RGB color is sRGB;
// normals and roughness are linear. No image downloads or per-frame work.
const TAU=Math.PI*2;
function generator(seed){return()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};}
function texture(data,n,srgb){
  const t=new T.DataTexture(data,n,n,T.RGBAFormat,T.UnsignedByteType);
  t.colorSpace=srgb?T.SRGBColorSpace:T.NoColorSpace;t.wrapS=t.wrapT=T.RepeatWrapping;
  t.magFilter=T.LinearFilter;t.minFilter=T.LinearMipmapLinearFilter;t.generateMipmaps=true;t.needsUpdate=true;return t;
}
export function surfaceSet(kind){
  const n=256,random=generator(kind==='wood'?1892:kind==='cloth'?743:1042);
  const height=new Float32Array(n*n),color=new Uint8Array(n*n*4),normal=new Uint8Array(n*n*4),rough=new Uint8Array(n*n*4);
  const boards=Array.from({length:8},()=>.83+random()*.29);
  const knots=Array.from({length:8},()=>[random(),random()*.36+.32]);
  const clamp=x=>Math.max(0,Math.min(1,x));
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    const u=x/n,v=y/n,i=y*n+x,p=i*4,noise=random()-.5;let h,c,rr;
    if(kind==='wood'){
      const b=Math.floor(v*8),local=v*8-b,[kx,ky]=knots[b];
      const dx=Math.min(Math.abs(u-kx),1-Math.abs(u-kx)),dy=local-ky;
      const knot=Math.exp(-((dx*11)**2+(dy*5)**2));
      const warp=.19*Math.sin(TAU*(u*2+b*.37))+.09*Math.sin(TAU*(u*5+local*.5))+knot*.9;
      const grain=.52+.28*Math.sin(TAU*(v*58+warp))+.13*Math.sin(TAU*(v*103+warp*1.9));
      const seam=Math.min(local,1-local)<.027;
      h=seam?.06:.43+.21*grain+.045*noise-knot*.12;
      const shade=(.73+.33*grain+.05*noise)*boards[b]*(seam?.48:1)*(1-.26*knot);
      c=[177*shade,127*shade,83*shade];rr=seam?.94:.70+.15*grain;
    }else if(kind==='cloth'){
      const warp=.5+.5*Math.sin(TAU*u*96),weft=.5+.5*Math.sin(TAU*v*96);
      const seam=Math.min((u*4)%1,1-(u*4)%1)<.012||v<.009||v>.991;
      h=.48+(warp-weft)*.11+(seam?.12:0);const shade=(.90+.035*(warp+weft)+.025*noise)*(seam?.80:1);
      c=[246*shade,239*shade,221*shade];rr=.91;
    }else{
      const a=.5+.5*Math.sin(TAU*(u*5+v*3)+.8*Math.sin(TAU*v*7));
      const b=.5+.5*Math.sin(TAU*(u*17-v*13)+1.2*Math.sin(TAU*u*5));
      h=.36+.28*a+.16*b+.09*noise;
      const shade=.79+.11*a+.08*b+.04*noise;c=[247*shade,247*shade,239*shade];rr=.88+.09*b;
    }
    height[i]=h;
    color[p]=Math.round(c[0]);color[p+1]=Math.round(c[1]);color[p+2]=Math.round(c[2]);color[p+3]=255;
    rough[p]=rough[p+1]=rough[p+2]=Math.round(clamp(rr)*255);rough[p+3]=255;
  }
  const at=(x,y)=>height[((y+n)%n)*n+(x+n)%n];
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    const strength=kind==='cloth'?.75:kind==='wood'?1.8:1.35;
    const dx=(at(x-1,y)-at(x+1,y))*strength,dy=(at(x,y-1)-at(x,y+1))*strength,inv=1/Math.hypot(dx,dy,1),p=(y*n+x)*4;
    normal[p]=Math.round(127.5*(1+dx*inv));normal[p+1]=Math.round(127.5*(1+dy*inv));normal[p+2]=Math.round(127.5*(1+inv));normal[p+3]=255;
  }
  return {map:texture(color,n,true),normalMap:texture(normal,n,false),roughnessMap:texture(rough,n,false)};
}
