import assert from 'node:assert/strict';
import {validateTerrain} from './terrain-art.js';
const maps=k=>Object.fromEntries(['color','normal','roughness'].map(n=>[n,{file:k+'-'+n+'.jpg',bytes:1000,sha256:'a'.repeat(64)}]));
const make=()=>({schema:1,surfaces:Object.fromEntries(['grass','road'].map(k=>[k,{license:'CC0-1.0',metres:2,maps:maps(k)}]))});
assert.equal(Object.keys(validateTerrain(make())).length,2);
for(const mutate of [m=>m.surfaces.grass.license='unknown',m=>m.surfaces.grass.maps.color.file='../bad.jpg',m=>m.surfaces.road.maps.normal.bytes=3000000,m=>m.surfaces.road.maps.roughness.sha256='bad',m=>{for(const s of Object.values(m.surfaces))for(const e of Object.values(s.maps))e.bytes=2*1048576;}]){
 const m=make();mutate(m);assert.throws(()=>validateTerrain(m));
}
console.log('PASS terrain manifest, CC0, safe paths and budget');
