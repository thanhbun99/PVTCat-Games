// Camera-only mathematics: no renderer or gameplay dependency.
const TAU=Math.PI*2;
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
const presets={
  tactical:{label:'Chiến thuật',yaw:Math.atan2(.43,1),pitch:Math.atan2(23*1.04-.7,Math.hypot(23*.43,23)),distance:Math.hypot(23*.43,23),fov:43,follow:false,min:9,max:52},
  chase:{label:'Sau tàu',yaw:Math.PI,pitch:.42,distance:11.5,fov:55,follow:true,min:5.5,max:30},
  cinematic:{label:'Sát mặt biển',yaw:-1.15,pitch:.14,distance:8.7,fov:52,follow:true,min:5.8,max:24},
  deck:{label:'Trên boong',yaw:0,pitch:-.035,distance:1,fov:65,follow:true,min:.65,max:1.55}
};
export const CAMERA_MODES=Object.freeze(Object.keys(presets));
export function createCameraRig(){
  let mode='tactical',yaw=0,pitch=0,zoom=1,cy=0,cp=0,cz=1;
  function select(id){
    if(!Object.hasOwn(presets,id))return false;
    mode=id;reset();return true;
  }
  function reset(){const p=presets[mode];yaw=cy=p.yaw;pitch=cp=p.pitch;zoom=cz=1;}
  function orbit(dx,dy){
    if(!Number.isFinite(dx)||!Number.isFinite(dy))return;
    yaw=wrap(yaw-dx*.006);
    pitch=mode==='deck'?clamp(pitch-dy*.0045,-.65,.65):clamp(pitch+dy*.0045,.07,1.43);
  }
  function magnify(factor){
    if(!Number.isFinite(factor)||factor<=0)return;
    const p=presets[mode];
    zoom=clamp(zoom*factor,p.min/p.distance,p.max/p.distance);
  }
  function update(dt,immediate=false){
    const t=immediate?1:1-Math.exp(-Math.max(0,dt)*13);
    cy=wrap(cy+wrap(yaw-cy)*t);cp+=(pitch-cp)*t;cz+=(zoom-cz)*t;
  }
  function pose(player,heading,portrait=false,heave=0){
    const p=presets[mode],az=cy+(p.follow?heading:0),x=player.x,z=player.z;
    if(mode==='deck'){
      // Near the forward deck, above the rail, looking in ship direction.
      const y=2.06+clamp(heave,-.32,.32),px=x+Math.sin(heading)*1.76,pz=z+Math.cos(heading)*1.76;
      return {eye:{x:px,y,z:pz},target:{x:px+Math.sin(az)*Math.cos(cp)*12,y:y+Math.sin(cp)*12,z:pz+Math.cos(az)*Math.cos(cp)*12},fov:clamp(p.fov*cz,42,90)};
    }
    const distance=clamp(p.distance*cz*(portrait&&mode==='tactical'?30/23:1),p.min,p.max);
    const y=mode==='tactical'?.7:1.45;
    // Distance is horizontal to keep the original overhead camera framing.
    const radius=distance/Math.cos(p.pitch),horizontal=radius*Math.cos(cp),rise=radius*Math.sin(cp);
    return {eye:{x:x+Math.sin(az)*horizontal,y:y+rise,z:z+Math.cos(az)*horizontal},target:{x,y,z},fov:p.fov};
  }
  reset();
  return {select,reset,orbit,magnify,update,pose,cycle(){select(CAMERA_MODES[(CAMERA_MODES.indexOf(mode)+1)%CAMERA_MODES.length]);},get mode(){return mode;},get label(){return presets[mode].label;},snapshot(){return {mode,yaw,pitch,zoom};}};
}
// Conservative line clearance for external cameras. No triangle raycast:
// sample the existing island footprint and shorten the camera arm, or lift
// it above nearby terrain if shortening would put it against the ship.
export function clearCamera(eye,target,islands,coastlineRadius){
  const dx=eye.x-target.x,dz=eye.z-target.z,dy=eye.y-target.y,dist=Math.hypot(dx,dz);
  if(dist<.01)return eye;
  const steps=Math.max(1,Math.ceil(dist/.75));
  for(let i=1;i<=steps;i++){
    const t=i/steps,x=target.x+dx*t,z=target.z+dz*t,y=target.y+dy*t;
    if(y>=15)continue;
    const obstruction=islands.some(island=>{
      const a=x-island.x,b=z-island.z;
      return Math.hypot(a,b)<coastlineRadius(island,Math.atan2(b,a))+.85;
    });
    if(!obstruction)continue;
    const safe=Math.max(0,(i-1)/steps-.025);
    if(dist*safe>=5.6)return {x:target.x+dx*safe,y:Math.max(target.y+dy*safe,2.0),z:target.z+dz*safe};
    return {x:target.x+dx/dist*.24,y:Math.max(15.6,eye.y),z:target.z+dz/dist*.24};
  }
  return eye;
}
// Pointer capture is limited to the canvas. Touch navigation buttons retain
// their own independent captures, so steering can continue while orbiting.
export function attachCameraInput(surface,rig){
  let active=false,points=new Map();
  function clear(){
    const ids=[...points.keys()];points.clear();
    for(const id of ids)try{if(surface.hasPointerCapture?.(id))surface.releasePointerCapture(id);}catch{}
    surface.classList.remove('camera-dragging');
  }
  surface.addEventListener('pointerdown',e=>{
    if(!active||(e.pointerType==='mouse'&&e.button!==0&&e.button!==2)||points.size>=2)return;
    e.preventDefault();points.set(e.pointerId,{x:e.clientX,y:e.clientY});
    try{surface.setPointerCapture(e.pointerId);}catch{}
    surface.classList.add('camera-dragging');
  });
  surface.addEventListener('pointermove',e=>{
    if(!active||!points.has(e.pointerId))return;
    const before=points.get(e.pointerId),after={x:e.clientX,y:e.clientY};
    if(points.size===1)rig.orbit(after.x-before.x,after.y-before.y);
    else{
      const other=[...points.entries()].find(([id])=>id!==e.pointerId)[1];
      const a=Math.hypot(before.x-other.x,before.y-other.y),b=Math.hypot(after.x-other.x,after.y-other.y);
      if(a>8&&b>8)rig.magnify(a/b);
    }
    points.set(e.pointerId,after);
  });
  function release(e){points.delete(e.pointerId);if(!points.size)surface.classList.remove('camera-dragging');}
  for(const name of ['pointerup','pointercancel','lostpointercapture'])surface.addEventListener(name,release);
  surface.addEventListener('wheel',e=>{
    if(!active||e.ctrlKey||e.metaKey)return;
    e.preventDefault();const delta=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?surface.clientHeight:1);
    rig.magnify(Math.exp(clamp(delta,-240,240)*.0018));
  },{passive:false});
  surface.addEventListener('contextmenu',e=>{if(active)e.preventDefault();});
  return {setActive(value){active=Boolean(value);clear();},clear};
}
