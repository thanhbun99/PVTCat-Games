import {test} from 'node:test';
import assert from 'node:assert/strict';
import {START,TYPES,overlaps,placementReason,roadBlocked,validateSave,initialState,corners,height,LIMIT,frameDelta} from '../domain.mjs';
const b=(type,x,z,a=0)=>({type,x,z,a,v:0});
test('world dimensions preserve human-scale buildings',()=>{assert.equal(TYPES.house.w,6);assert.equal(TYPES.house.d,8);assert.ok(TYPES.house.h>1.75);assert.equal(height(0,0),0);});
test('rotated rectangles use SAT, not inflated axis-aligned boxes',()=>{assert.equal(overlaps(b('wall',0,0,Math.PI/4),b('wall',1.8,1.8,Math.PI/4),0),false);assert.equal(overlaps(b('house',0,0,.4),b('tower',1,1,-.4)),true);});
test('roads block a footprint even when road runs through its middle',()=>{assert.equal(roadBlocked(b('house',-7,1)),true);});
test('build validation rejects overlap, farm, road, bounds and trees',()=>{assert.ok(placementReason(b('house',-13,-13),START,[],[500,300]));assert.ok(placementReason(b('house',27,26),START,[],[500,300]));assert.ok(placementReason(b('wall',-7,0),START,[],[500,300]));assert.ok(placementReason(b('house',38,35,.6),START,[],[500,300]));assert.ok(placementReason(b('house',11,27),START,[{x:11,z:27}],[500,300]));});
test('budget, invalid values and build cap are enforced',()=>{assert.ok(placementReason(b('tower',11,27),START,[],[79,40]));assert.ok(placementReason(b('house',NaN,27),START,[],[500,300]));assert.ok(placementReason(b('house',11,27),Array.from({length:LIMIT},()=>START[0]),[],[500,300]));});
test('valid location is available and rotated footprint stays in bounds',()=>{assert.equal(placementReason(b('house',11,27,.26),START,[],[500,300]),'');assert.ok(corners(b('house',11,27,.26)).every(p=>Math.abs(p[0])<39&&Math.abs(p[1])<38));});
test('save round trip preserves placements and deducted budget',()=>{const state={version:2,resources:[440,300],built:[b('house',11,27,.26)]};assert.deepEqual(validateSave(JSON.parse(JSON.stringify(state))),state);});
test('bad save cannot inject types, overlap, NaN, negative or fake funds',()=>{for(const bad of [null,{...initialState(),resources:[-1,0]},{...initialState(),version:9},{...initialState(),built:[b('alien',0,0)]},{...initialState(),built:[b('house',-13,-13)]},{...initialState(),resources:[600,300]}])assert.throws(()=>validateSave(bad));});

test('frame delta never reverses time and clamps long frames',()=>{assert.equal(frameDelta(99,100),0);assert.equal(frameDelta(110,100),.01);assert.equal(frameDelta(1100,100),.05);});
