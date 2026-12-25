const $=id=>document.getElementById(id);
const query=new URLSearchParams(location.search),engine=query.get('engine')==='three'?'three':'pc',api=query.get('api')==='webgl'?'webgl':'auto',height=[720,1080,1440].includes(Number(query.get('resolution')))?Number(query.get('resolution')):720,width=height*16/9;
const canvas=$('canvas');canvas.width=width;canvas.height=height;
for(const [id,value] of [['engine',engine],['api',api],['resolution',String(height)]]){$(id).value=value;$(id).onchange=()=>{const u=new URL(location.href);u.searchParams.set(id,$(id).value);location.href=u.href;};}
const started=performance.now();let gpu='',first=0,last=0,windowMs=0,windowFrames=0,bench=null,output='',assetMs=0,assetBytes=0,failed=false;
const key=()=>engine+'|'+gpu+'|'+width+'x'+height;
function history(){try{return JSON.parse(localStorage.getItem('pvtcat-engine-benchmark-v1')||'{}');}catch{return {};}}
function showHistory(){const r=history(),p=r['pc|'+gpu+'|'+width+'x'+height],t=r['three|'+gpu+'|'+width+'x'+height];const line=v=>v?v.fps.toFixed(1)+' FPS · P95 '+v.p95.toFixed(1)+' ms · mở '+v.start.toFixed(2)+' s':'chưa đo';$('history').textContent='Đã lưu (cùng backend và độ phân giải):\nPlayCanvas: '+line(p)+'\nThree.js: '+line(t);}
function frame(now){
 if(document.hidden||failed)return;
 if(!first){first=now;$('startup').textContent=(first/1000).toFixed(2)+' s';$('overlay').textContent='Đã hiển thị · '+canvas.width+' × '+canvas.height+' · '+gpu;$('bench').disabled=false;showHistory();}
 const dt=last?now-last:0;last=now;if(dt>0){windowMs+=dt;windowFrames++;}if(windowMs>=750){$('fps').textContent=String(Math.round(windowFrames*1000/windowMs));windowMs=0;windowFrames=0;}
 if(!bench)return;const elapsed=now-bench.start;
 if(elapsed<2000){$('bench').textContent='Làm nóng '+Math.ceil((2000-elapsed)/1000)+' s';return;}
 if(dt>0&&elapsed-dt>=2000&&elapsed<=12000)bench.samples.push(dt);$('bench').textContent='Đang đo '+Math.min(10,Math.floor((elapsed-2000)/1000))+'/10 s';
 if(elapsed>=12000){const s=bench.samples.sort((a,b)=>a-b),sum=s.reduce((a,b)=>a+b,0),fps=sum?s.length*1000/sum:0,p95=s[Math.max(0,Math.ceil(s.length*.95)-1)]||0;
 const known=performance.getEntriesByType('resource').filter(e=>e.transferSize>0),transfer=known.reduce((n,e)=>n+e.transferSize,0),heap=performance.memory?.usedJSHeapSize;
 output=(engine==='pc'?'PlayCanvas 2.25.0':'Three.js r188')+' · '+gpu+'\n'+canvas.width+' × '+canvas.height+' · '+s.length+' khung\nFPS: '+fps.toFixed(1)+' · P95: '+p95.toFixed(1)+' ms\nMở cảnh: '+(first/1000).toFixed(2)+' s\nGLB: '+(assetBytes/1024).toFixed(0)+' KiB · tải '+assetMs.toFixed(0)+' ms\nTransfer quan sát: '+(known.length?(transfer/1024).toFixed(0)+' KiB (chỉ mục có số liệu)':'không có dữ liệu')+'\nJS heap: '+(heap?(heap/1048576).toFixed(1)+' MiB (không phải VRAM)':'không hỗ trợ');
 $('result').textContent=output;$('copy').disabled=false;bench=null;$('bench').disabled=false;$('bench').textContent='Đo lại 10 giây';if(canvas.width===width&&canvas.height===height&&s.length)try{const h=history();h[key()]={fps,p95,start:first/1000};localStorage.setItem('pvtcat-engine-benchmark-v1',JSON.stringify(h));}catch{}showHistory();}
}
function pose(now){const t=bench?Math.max(0,(now-bench.start-2000)/1000):Math.max(0,(now-(first||started))/1000),a=.42+t*.105;return {camera:[Math.sin(a)*26,11,Math.cos(a)*26],target:[0,2,-7],ship:[0,.13*Math.sin(t*1.3),0],roll:.035*Math.sin(t*1.1),pitch:.045*Math.cos(t*1.3),enemy:[-14,.08*Math.sin(t+1),-13]};}
$('bench').onclick=()=>{bench={start:performance.now(),samples:[]};$('bench').disabled=true;$('result').textContent='Đang làm nóng; giữ trang ở phía trước.';};
$('copy').onclick=async()=>{try{await navigator.clipboard.writeText(output);$('copy').textContent='Đã sao chép';}catch{$('copy').textContent='Không sao chép được; chọn văn bản kết quả';}};
document.addEventListener('visibilitychange',()=>{last=0;windowMs=0;windowFrames=0;if(document.hidden&&bench){bench=null;$('bench').disabled=failed;$('bench').textContent='Đo lại 10 giây';$('result').textContent='Đã dừng vì chuyển thẻ.';}});
function fail(error){failed=true;bench=null;console.error(error);$('overlay').textContent='Không mở được cảnh: '+String(error?.message||error).slice(0,180)+'. Thử WebGL2 hoặc engine còn lại.';$('bench').disabled=true;}
try{$('overlay').textContent='Đang tải engine và tệp GLB dùng chung…';const fs=performance.now(),asset=fetch('./scene.glb?v=1').then(async r=>{if(!r.ok)throw Error('GLB HTTP '+r.status);const data=await r.arrayBuffer();assetMs=performance.now()-fs;assetBytes=data.byteLength;$('size').textContent=(assetBytes/1024).toFixed(0)+' KiB';return data;});const mod=engine==='pc'?import('./playcanvas.js?v=1'):import('./three.js?v=1');const [buffer,m]=await Promise.all([asset,mod]);await m.start({canvas,width,height,api,buffer,pose,frame,fail,onBackend(v){gpu=v;$('backend').textContent=v;}});}catch(error){fail(error);}
