import assert from 'node:assert/strict';
import {validateManifest} from './blender-art.js';
import {DEF} from './simulation.js';
const specs=[['house','a'],['house','b'],['hall','a'],['barracks','a'],['tower','a'],['wall','a'],['lumber','a'],['quarry','a'],['farm','a']];
const make=()=>({schema:1,generator:'Blender test',models:specs.map(([type,variant])=>({type,variant,file:type+'-'+variant+'.glb',bytes:1000,triangles:100,height:5,footprint:[DEF[type].w,DEF[type].d]}))});
assert.equal(validateManifest(make()).length,9);
for(const mutate of [d=>d.models.pop(),d=>d.models[0].file='../bad.glb',d=>d.models[0].bytes=9000000,d=>d.models[0].footprint=[100,100],d=>d.models[0].triangles=50000,d=>d.models[1]=d.models[0]]){
 const d=make();mutate(d);assert.throws(()=>validateManifest(d));
}
console.log('PASS Blender manifest whitelist, budget, scale, and completeness');
