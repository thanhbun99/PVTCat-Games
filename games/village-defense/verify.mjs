// Dependency-free release checks. No build, network request, or deployment here.
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';
const dir=path.dirname(fileURLToPath(import.meta.url));
const runtime=['index.html','style.css','shell.css','shell.js','preferences.js','audio.js','game.js','world.js','simulation.js','blender-art.js','living-art.js','terrain-art.js'];
let bytes=0;
for(const name of runtime){
 const full=path.join(dir,name),text=fs.readFileSync(full,'utf8');bytes+=Buffer.byteLength(text);
 if(name.endsWith('.js')){
  const result=spawnSync(process.execPath,['--check',full],{encoding:'utf8'});
  if(result.status!==0)throw Error(result.stderr);
 }
 for(const match of text.matchAll(/(?:from\s*|import\s*\()\s*['"]([^'"]+)['"]/g)){
  const url=match[1];if(!url.startsWith('.'))continue;
  const target=path.resolve(dir,url.split('?')[0]);
  if(!fs.existsSync(target))throw Error('Missing local import: '+name+' -> '+url);
  if(url.startsWith('./')&&url.includes('?')&&!url.endsWith('?v=0.5.3'))throw Error('Stale release import: '+url);
 }
}
const html=fs.readFileSync(path.join(dir,'index.html'),'utf8');
const ids=[...html.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]);
if(new Set(ids).size!==ids.length)throw Error('Duplicate HTML ids');
if(bytes>150*1024)throw Error('Own runtime source budget exceeded: '+bytes);
const manifest=JSON.parse(fs.readFileSync(path.join(dir,'assets-manifest.json'),'utf8'));
if(manifest.release!=='0.5.3'||manifest.engine.version!=='0.160.1')throw Error('Asset manifest mismatch');
console.log('PASS syntax, module graph, release imports, HTML ids, asset manifest');
console.log('Own runtime source: '+bytes+' bytes; budget 153600 bytes (excludes pinned Three.js).');
