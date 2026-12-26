// Real browser smoke test, no gameplay playthrough. CI dependencies stay outside the game.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../../..');
const game=path.join(root,'games/village-defense');
const dependencies=process.env.THANH_LANG_TEST_MODULES;
const chrome=process.env.THANH_LANG_CHROME;
if(!dependencies||!chrome)throw Error('CI browser environment missing');
const {chromium}=await import(pathToFileURL(path.join(dependencies,'playwright-core/index.mjs')).href);
const contentTypes={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json','.glb':'model/gltf-binary','.jpg':'image/jpeg','.png':'image/png','.svg':'image/svg+xml'};
const server=http.createServer(async(req,res)=>{
 try{
  const pathname=decodeURIComponent(new URL(req.url,'http://127.0.0.1').pathname);
  let name=path.resolve(root,'.'+pathname);
  if(name!==root&&!name.startsWith(root+path.sep))throw Error('path');
  if(pathname.endsWith('/'))name=path.join(name,'index.html');
  const bytes=await fs.readFile(name);
  res.writeHead(200,{'Content-Type':contentTypes[path.extname(name)]||'application/octet-stream','Cache-Control':'no-store'});res.end(bytes);
 }catch{res.writeHead(404);res.end('Not found');}
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
let browser;
try{
 browser=await chromium.launch({executablePath:chrome,headless:true,args:['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 const page=await browser.newPage({viewport:{width:1366,height:900},deviceScaleFactor:1});
 const errors=[],loaded=new Set();
 page.on('pageerror',e=>errors.push(String(e)));
 page.on('console',m=>{if(m.type()==='error'&&/WebGLProgram|shader error|VALIDATE_STATUS/i.test(m.text()))errors.push(m.text());});
 page.on('response',r=>{if(r.ok()&&r.url().endsWith('.glb'))loaded.add(new URL(r.url()).pathname.split('/').pop());});
 // Keep the production import map and loader unchanged. Serve the pinned npm
 // distribution for CDN requests, testing exactly the same engine and loader.
 await page.route('https://cdn.jsdelivr.net/npm/three@0.160.1/**',async route=>{
  try{
   const rel=new URL(route.request().url()).pathname.split('/npm/three@0.160.1/')[1];
   const dir=path.join(dependencies,'three'),file=path.resolve(dir,rel);
   if(!file.startsWith(dir+path.sep))throw Error('path');
   await route.fulfill({status:200,contentType:'text/javascript',body:await fs.readFile(file),headers:{'Access-Control-Allow-Origin':'*'}});
  }catch{await route.abort();}
 });
 await page.addInitScript(()=>localStorage.setItem('pvtcat.thanh-lang.settings.v2',JSON.stringify({quality:'medium',sound:false,ambient:false,volume:0})));
 const url='http://127.0.0.1:'+server.address().port+'/games/village-defense/';
 await page.goto(url,{waitUntil:'domcontentloaded'});
 await page.locator('#start-game').click();
 await page.waitForFunction(()=>!document.querySelector('#hud').hidden||document.querySelector('#failure').open,{},{timeout:120000});
 if(await page.locator('#failure').evaluate(d=>d.open))throw Error(await page.locator('#failure-detail').textContent());
 const manifest=JSON.parse(await fs.readFile(path.join(game,'assets/blender/manifest.json'),'utf8'));
 const label=await page.locator('.identity small').textContent();
 assert.match(label,new RegExp('BLENDER '+manifest.models.length+'/'+manifest.models.length));
 const living=JSON.parse(await fs.readFile(path.join(game,'assets/living/manifest.json'),'utf8'));
 assert.equal(loaded.size,manifest.models.length+living.models.length);
 assert.match(label,/5\/5/);
 const stats=await page.locator('#world').evaluate(el=>({rigged:Number(el.dataset.rigged),people:Number(el.dataset.riggedPeople),trees:Number(el.dataset.treeMeshes),terrain:Number(el.dataset.terrain),terrainPbr:Number(el.dataset.terrainPbr)}));
 assert.equal(stats.rigged,3);assert.ok(stats.people>=12);assert.ok(stats.trees>=2);assert.equal(stats.terrain,6);assert.equal(stats.terrainPbr,6);
 await page.locator('.card-art img').first().evaluate(async img=>{await img.decode();if(!img.naturalWidth)throw Error('Missing Blender card');});
 const webgl=await page.locator('#world canvas').evaluate(c=>{
  const gl=c.getContext('webgl2')||c.getContext('webgl');return gl&&!gl.isContextLost()?gl.getParameter(gl.VERSION):null;
 });
 assert.ok(webgl,'Missing live WebGL context');
 assert.equal(await page.locator('#world canvas').count(),1);
 // Capture the real scene after the first completed frames, not a mock renderer.
 await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
 const screenshot=path.join(game,'assets/living/web-review.jpg');
 await page.screenshot({path:screenshot,type:'jpeg',quality:90,timeout:60000});
 assert.ok((await fs.stat(screenshot)).size>20000,'Empty browser screenshot');
 await page.mouse.move(680,390);await page.mouse.wheel(0,-420);
 await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
 await page.screenshot({path:path.join(game,'assets/living/web-closeup.jpg'),type:'jpeg',quality:90,timeout:60000});
 assert.deepEqual(errors,[]);
 console.log('PASS real Chromium WebGL; loaded '+loaded.size+' GLBs; '+webgl);
 await fs.writeFile(path.join(game,'assets/living/web-review.json'),JSON.stringify({models:loaded.size,...stats,webgl,viewport:[1366,900],quality:'medium',renderer:'software smoke test; not a GPU benchmark'},null,2)+'\n');
} finally {await browser?.close();await new Promise(r=>server.close(r));}
