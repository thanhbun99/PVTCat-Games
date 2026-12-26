// Fixed-capacity world-space history, independent of the renderer.
export const WAKE_ROWS=128, WAKE_COLS=11;
const LIFE=4.1, STEP=.36, STERN=2.06;
const smooth=(a,b,x)=>{const t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t);};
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
    const fx=Math.sin(heading)*sign,fz=Math.cos(heading)*sign,ex=x-fx*STERN,ez=z-fz*STERN,power=Math.min(1,actual/8.5);
    if(!emitting||sign!==sign0||fx*fx0+fz*fz0<-.15){
      add(px-fx*STERN,pz-fz*STERN,fx,fz,clock-dt,power,true);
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
  // Distance to both ends of each connected ribbon segment, including
  // a new segment after reversing. Feather the actual ends, not just age.
  const frontDist=new Float32Array(WAKE_ROWS),backDist=new Float32Array(WAKE_ROWS);
  function write(pos,uv,ages,powers,indices,caps){
    let n=0;
    for(let i=0;i<count;i++){
      const p=at(i),prev=i?at(i-1):p;
      backDist[i]=!i||p.cut?0:backDist[i-1]+Math.hypot(p.x-prev.x,p.z-prev.z);
    }
    for(let i=count-1;i>=0;i--){
      const p=at(i),next=i+1<count?at(i+1):p;
      frontDist[i]=i===count-1||next.cut?0:frontDist[i+1]+Math.hypot(p.x-next.x,p.z-next.z);
    }
    for(let i=0;i<count;i++){
      const p=at(i),age=Math.max(0,clock-p.born),t=Math.min(1,age/LIFE);
      // Kelvin-inspired two arms: spread proportional to travel speed and
      // age, giving a visibly open V instead of a nearly parallel strip.
      // Keep geometry anchored to the water-space emission position.
      const width=.66+p.power*.42+age*(.26+3.85*p.power);
      const drift=Math.sin(p.born*2.3+p.x*.18+p.z*.12)*age*.10;
      const front=smooth(0,.52,frontDist[i]),back=smooth(0,1.05,backDist[i]);
      const cap=front*back;
      const nose=.52+.48*front;
      for(let j=0;j<WAKE_COLS;j++){
        const side=j/(WAKE_COLS-1)*2-1,k=i*WAKE_COLS+j;
        const across=side*width*nose+drift+side*Math.sin(p.born*3.1+side*2.2)*t*.09;
        pos[k*3]=p.x+p.nx*across;pos[k*3+1]=0;pos[k*3+2]=p.z+p.nz*across;
        uv[k*2]=j/(WAKE_COLS-1);uv[k*2+1]=t;ages[k]=age;powers[k]=p.power;caps[k]=cap;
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
