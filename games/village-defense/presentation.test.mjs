import assert from 'node:assert/strict';
import {normalizePreferences,readPreferences,pixelRatio,PROFILES,summary} from './preferences.js';
import {createAudio} from './audio.js';
import {newGame,saveData,loadData} from './simulation.js';
let count=0;
const test=async(name,fn)=>{await fn();count++;console.log('PASS '+name);};
await test('balanced defaults and migration from old settings',()=>{
 assert.equal(normalizePreferences(null).quality,'medium');
 assert.equal(normalizePreferences({quality:'high'}).quality,'high');
 assert.equal(normalizePreferences({quality:'broken',volume:NaN}).volume,.35);
 assert.equal(normalizePreferences({volume:500}).volume,1);
 assert.equal(normalizePreferences({volume:-2,sound:false}).volume,0);
});
await test('corrupt or blocked preference storage does not crash',()=>{
 assert.equal(readPreferences({getItem(){throw Error('blocked');}}).quality,'medium');
 assert.equal(readPreferences({getItem(){return 'not json';}}).quality,'medium');
});
await test('render pixel budgets hold on high density and 4K screens',()=>{
 for(const name of Object.keys(PROFILES))for(const [w,h,dpr] of [[1920,1080,1],[3840,2160,2],[390,844,3]]){
  const ratio=pixelRatio(name,w,h,dpr);
  assert(w*h*ratio*ratio<=PROFILES[name].pixels+1);
  assert(ratio<=PROFILES[name].dpr);
 }
 assert.equal(pixelRatio('unknown',1920,1080,1),1);
});
await test('release does not break existing save schema',()=>{
 const s=newGame(),copy=loadData(saveData(s));assert(copy);assert.equal(copy.version,2);
 assert.deepEqual(summary(copy),{wave:0,people:12,guards:2,buildings:6,minutes:0});
});
await test('audio degrades to silence without AudioContext',async()=>{
 const sound=createAudio(normalizePreferences({}),{});
 assert.equal(await sound.unlock(),false);sound.play('wave');sound.update(10,false);sound.setActive(false);sound.dispose();
});
await test('audio is lazy, muted startup allocates no context',async()=>{
 let created=0;
 const sound=createAudio(normalizePreferences({sound:false}),{AudioContext:class{constructor(){created++;}}});
 assert.equal(created,0);assert.equal(await sound.unlock(),true);assert.equal(created,0);
 sound.configure(normalizePreferences({sound:false,volume:0}));assert.equal(sound.status().voices,0);
});
console.log(count+' presentation tests passed');
