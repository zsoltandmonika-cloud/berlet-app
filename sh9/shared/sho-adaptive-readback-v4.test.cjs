const test=require('node:test'),assert=require('node:assert/strict');
require('./sho-adaptive-readback-v4.js');
const {createPlayer}=globalThis.SHOAdaptiveReadback;
function fixture(){
 const scheduled=[],ctx={currentTime:0,destination:{},createBuffer(_,n,rate){const values=new Float32Array(n);return{duration:n/rate,getChannelData(){return values}}},createBufferSource(){return{connect(){},disconnect(){},start(at){scheduled.push({at,end:at+this.buffer.duration,source:this})},stop(){this.stopped=true}}}};
 const pcm=s=>new Uint8Array(Math.round(s*24000)*2);
 return {ctx,scheduled,pcm};
}
test('initial buffer, sample order and contiguous scheduling',()=>{
 const {ctx,scheduled,pcm}=fixture();const p=createPlayer(ctx);
 p.append(pcm(.2));assert.equal(scheduled.length,0);
 ctx.currentTime=.1;p.append(pcm(.2));assert.equal(scheduled.length,2);
 assert.ok(Math.abs(scheduled[0].at-.18)<1e-8);
 assert.equal(scheduled[0].end,scheduled[1].at);
 ctx.currentTime=.2;p.append(pcm(.25));assert.equal(scheduled[1].end,scheduled[2].at);
 assert.equal(p.metrics().scheduledUnderruns,0);assert.equal(p.metrics().frames,15600);
});
test('underrun increases buffer target, measures scheduling gap, never drops frames',()=>{
 const {ctx,scheduled,pcm}=fixture();const p=createPlayer(ctx);
 p.append(pcm(.4));ctx.currentTime=.7;p.append(pcm(.25));
 assert.equal(scheduled.length,1);assert.equal(p.metrics().scheduledUnderruns,1);
 assert.ok(Math.abs(p.metrics().targetSeconds-.6)<1e-8);
 ctx.currentTime=.9;p.append(pcm(.35));
 assert.equal(scheduled.length,3);assert.equal(scheduled[1].end,scheduled[2].at);
 assert.ok(Math.abs(p.metrics().scheduledGapSeconds-.5)<1e-8);
 assert.equal(p.metrics().frames,24000);
});
test('finish flushes short tail, rejects further input, clear releases scheduled audio',()=>{
 const {ctx,scheduled,pcm}=fixture();const p=createPlayer(ctx);p.append(pcm(.1));assert.equal(scheduled.length,0);
 p.finish();assert.equal(scheduled.length,1);assert.throws(()=>p.append(pcm(.1)),/player_not_accepting/);
 p.clear();assert.equal(p.queued(),0);assert.ok(scheduled.every(x=>x.source.stopped));assert.ok(p.metrics().disposed);
});
test('reject invalid PCM and bounded queue overflow; no frame count changes',()=>{
 const {ctx,pcm}=fixture();const p=createPlayer(ctx,{maxQueuedSeconds:2});
 assert.throws(()=>p.append(new Uint8Array(1)),/invalid_pcm/);
 assert.throws(()=>p.append(pcm(3)),/buffer_capacity_exceeded/);assert.equal(p.metrics().frames,0);
});
test('suspended audio clock does not introduce artificial gaps during pause',()=>{
 const {ctx,scheduled,pcm}=fixture();const p=createPlayer(ctx);p.append(pcm(.4));ctx.currentTime=.1;
 p.append(pcm(.2));p.append(pcm(.2));assert.equal(scheduled[0].end,scheduled[1].at);
 assert.equal(scheduled[1].end,scheduled[2].at);assert.equal(p.metrics().scheduledUnderruns,0);
});
