import { ISLANDS, WORLD_LIMIT, PORTS, coastlineRadius } from './config.js?v=0.7.0';

// Draw terrain once at 2x resolution; redraw moving symbols at only 10 Hz.
export function createMinimap(canvas){
  const ctx=canvas.getContext('2d'),size=640,center=size/2,baseScale=(size/2-48)/WORLD_LIMIT;
  canvas.width=canvas.height=size;
  const background=document.createElement('canvas');background.width=background.height=size;
  const bg=background.getContext('2d');
  bg.fillStyle='#103a45';bg.fillRect(0,0,size,size);
  bg.strokeStyle='#b9dbcf18';bg.lineWidth=1.5;
  for(let i=32;i<size;i+=44){bg.beginPath();bg.moveTo(i,0);bg.lineTo(i,size);bg.moveTo(0,i);bg.lineTo(size,i);bg.stroke();}
  bg.save();bg.translate(center,center);bg.scale(baseScale,baseScale);
  bg.strokeStyle='#b7ccbd72';bg.setLineDash([1.4,1.8]);bg.lineWidth=.4;
  bg.strokeRect(-WORLD_LIMIT,-WORLD_LIMIT,WORLD_LIMIT*2,WORLD_LIMIT*2);bg.setLineDash([]);
  for(const island of ISLANDS){
    bg.beginPath();
    for(let i=0;i<=64;i++){const a=i/64*Math.PI*2,r=coastlineRadius(island,a),x=island.x+Math.cos(a)*r,z=island.z+Math.sin(a)*r;i?bg.lineTo(x,z):bg.moveTo(x,z);}
    bg.closePath();bg.fillStyle='#769d7a';bg.fill();bg.strokeStyle='#d5c38b';bg.lineWidth=.9;bg.stroke();
    bg.fillStyle='#345e51';bg.beginPath();bg.ellipse(island.x,island.z,island.r*.53,island.r*.47,.35,0,Math.PI*2);bg.fill();
  }
  // Port icons are part of the cached chart, not another per-frame pass.
  for(const port of PORTS){
    bg.fillStyle='#80d2d7';bg.strokeStyle='#153940';bg.lineWidth=.55;
    bg.fillRect(port.x-1.6,port.z-1.6,3.2,3.2);bg.strokeRect(port.x-1.6,port.z-1.6,3.2,3.2);
  }
  bg.restore();
  let elapsed=.2,near=false;
  function viewport(player){
    const zoom=near?3:1;
    const half=size/(2*zoom),px=center+player.position.x*baseScale,pz=center+player.position.z*baseScale;
    const clamp=v=>Math.max(half,Math.min(size-half,v));
    return {zoom,cx:near?clamp(px):center,cz:near?clamp(pz):center};
  }
  function draw(player,heading,treasures,enemies){
    const {zoom,cx,cz}=viewport(player),half=size/(2*zoom);
    ctx.drawImage(background,cx-half,cz-half,half*2,half*2,0,0,size,size);
    function point(x,z){return [center+(center+x*baseScale-cx)*zoom,center+(center+z*baseScale-cz)*zoom];}
    function marker(x,z,color,diamond=false){
      const [px,pz]=point(x,z);
      if(px<12||pz<12||px>size-12||pz>size-12)return;
      ctx.beginPath();
      if(diamond){ctx.moveTo(px,pz-9);ctx.lineTo(px+8,pz);ctx.lineTo(px,pz+9);ctx.lineTo(px-8,pz);ctx.closePath();}
      else ctx.arc(px,pz,7,0,Math.PI*2);
      ctx.fillStyle=color;ctx.fill();ctx.strokeStyle='#071f2b';ctx.lineWidth=2;ctx.stroke();
    }
    for(const t of treasures)if(!t.collected){const {x,z}=t.position;marker(x,z,'#ffdb83',true);}
    for(const e of enemies)if(e.hp>0&&e.ship.visible)marker(e.ship.position.x,e.ship.position.z,'#ff8065');
    const [px,pz]=point(player.position.x,player.position.z);
    ctx.save();ctx.translate(px,pz);
    ctx.beginPath();ctx.arc(0,0,18,0,Math.PI*2);ctx.strokeStyle='#e7eee788';ctx.lineWidth=2;ctx.stroke();
    ctx.rotate(-heading);ctx.beginPath();ctx.moveTo(0,15);ctx.lineTo(-9,-10);ctx.lineTo(0,-6);ctx.lineTo(9,-10);ctx.closePath();
    ctx.fillStyle='#fff9e6';ctx.fill();ctx.strokeStyle='#0a2933';ctx.lineWidth=2.5;ctx.stroke();ctx.restore();
    // Compass remains readable and does not scale or scroll with the world.
    ctx.font='600 25px "Segoe UI",Arial,sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';
    ctx.lineWidth=5;ctx.strokeStyle='#10333f';ctx.fillStyle='#d6e8df';
    for(const [label,x,y] of [['B',center,20],['N',center,size-20],['T',20,center],['Đ',size-20,center]]){ctx.strokeText(label,x,y);ctx.fillText(label,x,y);}
    const units=near?20:50,bar=units*baseScale*zoom;
    ctx.fillStyle='#c9dcd4';ctx.fillRect(24,size-36,bar,3);ctx.fillRect(24,size-40,3,11);ctx.fillRect(24+bar-3,size-40,3,11);
    ctx.font='19px "Segoe UI",Arial,sans-serif';ctx.textAlign='left';ctx.fillText(units+' đơn vị',24,size-53);
  }
  return {
    toggleZoom(){near=!near;elapsed=.2;return near;},
    update(dt,player,heading,treasures,enemies){elapsed+=dt;if(elapsed<.1)return;elapsed=0;draw(player,heading,treasures,enemies);}
  };
}
