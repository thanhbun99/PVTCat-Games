// Fixed-capacity world-space history, independent of the renderer.
export const WAKE_ROWS=128, WAKE_COLS=7;
const LIFE=4.1, STEP=.36;
export function createWakeHistory(){
  const data=Array.from({length:WAKE_ROWS},()=>({x:0,z:0,nx:0,nz:0,born:0,power:0,cut:false}));
  let head=0,count=0,clock=0,known=false,emitting=false,px=0,pz=0,sx=0,sz=0,carry=0,fx0=0,fz0=0,sign0=0;
  function reset(){head=count=clock=0;known=emitting=false;carry=0;sign0=0;}
  function at(i){return data[(head-count+i+WAKE_ROWS)%WAKE_ROWS];}
  function add(x,z,dx,dz,born,power,cut){
    Object.assign(data[head],{x,z,nx:dz,nz:-dx,born,power,cut});
    head=(head+1)%WAKE_ROWS;count=Math.min(count+1,WAKE_ROWS);
  }
  function update(dt,x,z,heading,speed,enabled=true){
    if(!(dt>0)||!Number.isFinite(dt))return;
    clock+=dt;while(count&&clock-at(0).born>=LIFE)count--;
    if(!enabled||![x,z,heading,speed].every(Number.isFinite)){known=emitting=false;carry=0;return;}
    if(!known){px=x;pz=z;known=true;return;}
    const travel=Math.hypot(x-px,z-pz),actual=travel/dt,sign=speed<0?-1:1;
    if(travel>Math.max(3,dt*16)){reset();px=x;pz=z;known=true;return;}
    if(actual<.32||Math.abs(speed)<.30){px=x;pz=z;emitting=false;carry=0;return;}
    const fx=Math.sin(heading)*sign,fz=Math.cos(heading)*sign,ex=x-fx*2.35,ez=z-fz*2.35,power=Math.min(1,actual/8.5);
    if(!emitting||sign!==sign0||fx*fx0+fz*fz0<-.15){
      add(px-fx*2.35,pz-fz*2.35,fx,fz,clock-dt,power,true);
      add(ex,ez,fx,fz,clock,power,false);carry=0;emitting=true;
    }else{
      const len=Math.hypot(ex-sx,ez-sz);
      if(len>.00001){
        let distance=STEP-carry;
        for(;distance<=len;distance+=STEP){
          const t=distance/len,ux=fx0+(fx-fx0)*t,uz=fz0+(fz-fz0)*t,n=Math.hypot(ux,uz)||1;
          add(sx+(ex-sx)*t,sz+(ez-sz)*t,ux/n,uz/n,clock-dt+dt*t,power,false);
        }
        carry=Math.max(0,len-(distance-STEP));
      }
    }
    px=x;pz=z;sx=ex;sz=ez;fx0=fx;fz0=fz;sign0=sign;
  }
  function write(pos,uv,ages,powers,indices){
    let n=0;
    for(let i=0;i<count;i++){
      const p=at(i),age=Math.max(0,clock-p.born),t=Math.min(1,age/LIFE);
      const width=.62+p.power*.76+age*(.24+.32*p.power);
      const drift=Math.sin(p.born*2.3+p.x*.18+p.z*.12)*age*.13;
      for(let j=0;j<WAKE_COLS;j++){
        const side=j/(WAKE_COLS-1)*2-1,k=i*WAKE_COLS+j;
        const across=side*width+drift+side*Math.sin(p.born*3.1+side*2.2)*t*.11;
        pos[k*3]=p.x+p.nx*across;pos[k*3+1]=0;pos[k*3+2]=p.z+p.nz*across;
        uv[k*2]=j/(WAKE_COLS-1);uv[k*2+1]=t;ages[k]=age;powers[k]=p.power;
      }
      if(i&&!p.cut)for(let j=0;j<WAKE_COLS-1;j++){
        const a=(i-1)*WAKE_COLS+j,b=a+1,c=a+WAKE_COLS,e=c+1;
        indices[n++]=a;indices[n++]=c;indices[n++]=b;indices[n++]=b;indices[n++]=c;indices[n++]=e;
      }
    }
    return n;
  }
  return {update,write,reset,get count(){return count;}};
}
