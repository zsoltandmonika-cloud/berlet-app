import test from 'node:test';
import assert from 'node:assert/strict';
import {defaultInterval,defaultMode,intervals,normalizeInterval,readInterval,saveInterval,readMode,saveMode} from './worker-cadence.mjs';
function storage(){const m=new Map();return {getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v)}}
test('default interval 15, mode interval, allowed values only',()=>{
 const s=storage();assert.equal(defaultInterval,15);assert.equal(defaultMode,'interval');assert.equal(readInterval(s),15);assert.equal(readMode(s),'interval');
 assert.deepEqual(intervals,[5,10,15,20,30,60]);for(const n of intervals){assert.equal(normalizeInterval(n),n);assert.equal(normalizeInterval(String(n)),n)}
 for(const x of [0,1,7,90,NaN,null,true,'','15.1','15x',{}])assert.equal(normalizeInterval(x),null);
 assert.throws(()=>saveInterval(s,7),/INVALID_INTERVAL/);assert.throws(()=>saveMode(s,'unknown'),/INVALID_MODE/);
});
test('persist mode independently of interval, restore interval on switch back',()=>{
 const s=storage();saveInterval(s,20);saveMode(s,'persistent');assert.equal(readMode(s),'persistent');assert.equal(readInterval(s),20);saveMode(s,'interval');assert.equal(readInterval(s),20);
});
test('blocked storage falls back safely, cannot claim write success',()=>{
 const s={getItem(){throw Error('blocked')},setItem(){throw Error('blocked')}};assert.equal(readInterval(s),15);assert.equal(readMode(s),'interval');assert.throws(()=>saveMode(s,'persistent'));assert.throws(()=>saveInterval(s,10));
});
