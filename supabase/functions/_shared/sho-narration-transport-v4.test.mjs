import test from 'node:test';
import assert from 'node:assert/strict';
import {EventEmitter} from 'node:events';
import {Buffer} from 'node:buffer';
import {runNarrationV4,NARRATION_ENDPOINT} from './sho-narration-transport-v4.mjs';
const voiceId='voice_fixture_v4';
const text=('Ez az első bekezdés, 42 ponttal. A következő lépés ellenőrzése fontos.\n\n'+
 'A második bekezdés 12,5 százalékos eltérést jelez. A méréseket külön kell értékelni.\n\n').repeat(4).trim();
const started={type:'session.started',session:{id:'fixture_session',model:'gpt-live-1.2',audio:{format:{type:'audio/pcm',rate:24000},output:{voice:{id:voiceId}}}}};
const audio={type:'session.output_audio.delta',delta:Buffer.alloc(4800).toString('base64')};
const closed={type:'session.closed',reason:'close_requested',session:{id:'fixture_session'},usage:{seconds:18}};
function fixture(overrides={}){
 let time=0,seq=0;const tasks=new Map(),calls=[],audioFrames=[];
 const clock={
  setTimeout(fn,ms){const id=++seq;tasks.set(id,{fn,at:time+ms,interval:0});return id},
  clearTimeout(id){tasks.delete(id)},
  setInterval(fn,ms){const id=++seq;tasks.set(id,{fn,at:time+ms,interval:ms});return id},
  clearInterval(id){tasks.delete(id)},
  advance(ms){const end=time+ms;for(;;){const next=[...tasks].sort((a,b)=>a[1].at-b[1].at||a[0]-b[0])[0];if(!next||next[1].at>end)break;
   const [id,t]=next;time=t.at;if(t.interval)t.at+=t.interval;else tasks.delete(id);t.fn()}time=end}
 };
 const ws=new EventEmitter();
 ws.sent=[];ws.terminated=0;ws.send=raw=>ws.sent.push(JSON.parse(raw));ws.terminate=()=>{ws.terminated++;ws.emit('close')};
 const controller=new AbortController();
 const opts={voiceId,text,clock,now:()=>time,signal:controller.signal,
  claim:async x=>{calls.push(['claim',x]);return 'claimed'},
  settle:async x=>{calls.push(['settle',x]);return true},
  connect:url=>{calls.push(['connect',url]);return ws},
  onAudio:b=>audioFrames.push(b.length),...overrides};
 const emit=e=>ws.emit('message',JSON.stringify(e));
 const launch=async()=>{const promise=runNarrationV4(opts);promise.catch(()=>{});await Promise.resolve();return {promise}};
 const start=()=>{ws.emit('open');emit(started)};
 return {opts,clock,tasks,calls,audioFrames,ws,controller,emit,launch,start};
}
test('one claim, one Live session, ordered streaming, tail drain, one confirmed settlement',async()=>{
 const f=fixture(),{promise}=await f.launch();f.start();
 assert.deepEqual(f.calls,[['claim',{maxSeconds:60,reservedNano:100000000}],['connect',NARRATION_ENDPOINT]]);
 const initial=f.ws.sent[0];assert.equal(initial.type,'session.start');assert.equal(initial.session.input[1].content[0].text,text);
 f.clock.advance(400);f.emit(audio);f.emit({type:'session.output_transcript.delta',delta:text});
 f.clock.advance(1000);f.emit(audio);f.clock.advance(1799);
 assert.equal(f.ws.sent.filter(x=>x.type==='session.close').length,0);
 f.clock.advance(1);assert.equal(f.ws.sent.filter(x=>x.type==='session.close').length,1);
 f.emit(closed);
 const result=await promise;
 assert.equal(result.transcriptExact,true);assert.equal(result.firstAudioMs,400);
 assert.deepEqual(f.audioFrames,[4800,4800]);assert.equal(f.ws.terminated,1);assert.equal(f.tasks.size,0);
 assert.deepEqual(f.calls.at(-1),['settle',{status:'completed',usageSeconds:18}]);
});
test('credit denial and invalid passage never open provider connection',async()=>{
 const f=fixture({claim:async()=> 'voice_busy'});
 await assert.rejects(runNarrationV4(f.opts),/voice_credit_denied/);
 assert.equal(f.calls.length,0);assert.equal(f.ws.sent.length,0);
 const invalid=fixture({text:'  '});await assert.rejects(runNarrationV4(invalid.opts),/invalid_passage/);assert.equal(invalid.calls.length,0);
});
test('cancel after claim terminates and settles failure only once',async()=>{
 const f=fixture(),{promise}=await f.launch();f.start();f.emit(audio);f.controller.abort();
 await assert.rejects(promise,/cancelled/);
 assert.deepEqual(f.calls.at(-1),['settle',{status:'failed',usageSeconds:null}]);
 assert.equal(f.calls.filter(x=>x[0]==='settle').length,1);assert.equal(f.ws.terminated,1);assert.equal(f.tasks.size,0);
});
test('hard deadline stops incomplete narration even during ongoing PCM',async()=>{
 const f=fixture(),{promise}=await f.launch();f.start();
 f.clock.advance(30000);f.emit(audio);f.clock.advance(29999);f.emit(audio);f.clock.advance(1);
 await assert.rejects(promise,/reserved_duration_exceeded/);
 assert.equal(f.ws.terminated,1);assert.equal(f.tasks.size,0);
 assert.deepEqual(f.calls.at(-1),['settle',{status:'failed',usageSeconds:null}]);
});
test('provider cannot close successfully without explicit close and matching identity',async()=>{
 const f=fixture(),{promise}=await f.launch();f.start();f.emit(audio);f.emit(closed);
 await assert.rejects(promise,/finalization_unconfirmed/);
 assert.equal(f.calls.at(-1)[1].status,'failed');
});
test('unverified settlement overrides completed transport result',async()=>{
 const f=fixture({settle:async()=>false}),{promise}=await f.launch();f.start();f.emit(audio);
 f.emit({type:'session.output_transcript.delta',delta:text});f.clock.advance(1800);f.emit(closed);
 await assert.rejects(promise,/usage_record_failed/);assert.equal(f.ws.terminated,1);
});
test('changed transcript after close is explicitly failed with known usage, no retry',async()=>{
 const f=fixture(),{promise}=await f.launch();f.start();f.emit(audio);
 f.emit({type:'session.output_transcript.delta',delta:text});f.clock.advance(1800);
 f.emit({type:'session.output_transcript.delta',delta:' Extra.'});f.emit(closed);
 await assert.rejects(promise,/transcript_mismatch/);
 assert.deepEqual(f.calls.at(-1),['settle',{status:'failed',usageSeconds:18}]);
 assert.equal(f.calls.filter(x=>x[0]==='connect').length,1);
});

test('uncertain transcript requests close before hard deadline and records known usage as failed',async()=>{
 const f=fixture(),{promise}=await f.launch();f.start();f.emit(audio);
 f.emit({type:'session.output_transcript.delta',delta:'Eltérő szöveg.'});
 f.clock.advance(54999);assert.equal(f.ws.sent.filter(x=>x.type==='session.close').length,0);
 f.clock.advance(1);assert.equal(f.ws.sent.filter(x=>x.type==='session.close').length,1);
 f.emit({...closed,usage:{seconds:56}});
 await assert.rejects(promise,/transcript_mismatch/);
 assert.deepEqual(f.calls.at(-1),['settle',{status:'failed',usageSeconds:56}]);
 assert.equal(f.tasks.size,0);
});
