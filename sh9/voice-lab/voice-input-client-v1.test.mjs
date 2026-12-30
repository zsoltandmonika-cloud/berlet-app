import test from 'node:test';
import assert from 'node:assert/strict';
import {startUnifiedDictation} from './voice-input-client-v1.mjs';
function fixture({profile='z',enabled=true}={}){
 const calls=[],states=[],id={owner:'owner',profile,token:'test-token'};
 let resolveCapture,rejectCapture,active=true,recorder;
 const captureStarted=new Promise(r=>resolveCapture=r);
 const options={server:'https://test.invalid',publishableKey:'public-test',getIdentity:async()=>id,isCurrent:()=>active,onState:s=>states.push(s),makeId:()=> 'test-request',
  fetcher:async(url,request)=>{
   calls.push({url,headers:request.headers,body:typeof request.body==='string'?JSON.parse(request.body):request.body.slice()});
   if(calls.length===1)return Response.json({inputEnabled:enabled,models:[{purpose:'input',model:'gpt-live-transcribe',available:true}]});
   return Response.json({requestId:'test-request',sessionClosed:true,text:profile==='m'?'Good morning. Jó reggelt!':'Jó reggelt!'});
  },
  capture:async({onChunk})=>{
   const finished=new Promise((resolve,reject)=>{rejectCapture=reject;recorder={finished:null,stop:async()=>{onChunk(new Uint8Array(4800));resolve({bytes:4800,reason:'stopped'})},cancel:()=>reject(Error('voice_cancelled'))}});
   recorder.finished=finished;finished.catch(()=>{});resolveCapture();return recorder;
  }
 };
 return {options,calls,states,captureStarted,invalidate(){active=false},getRecorder:()=>recorder};
}
test('HU and mixed English dictation uses same existing service and waits for explicit stop',async()=>{
 for(const profile of ['z','m']){
  const f=fixture({profile}),s=startUnifiedDictation(f.options);await f.captureStarted;await Promise.resolve();
  assert.equal(f.calls.length,1);s.stop();
  assert.equal(await s.finished,profile==='m'?'Good morning. Jó reggelt!':'Jó reggelt!');
  assert.deepEqual(f.calls[0].body,{action:'status',profile});
  assert.equal(f.calls[1].headers['x-sho-profile'],profile);
  assert.equal(f.calls[1].headers['x-sho-audio-consent'],'1');
  assert.equal(f.calls[1].body.byteLength,4800);
  assert.deepEqual(f.states,['checking','recording','transcribing','idle']);
 }
});
test('disabled service never acquires microphone or uploads audio',async()=>{
 const f=fixture({enabled:false});
 await assert.rejects(startUnifiedDictation(f.options).finished,/voice_input_disabled/);
 assert.equal(f.calls.length,1);assert.equal(f.getRecorder(),undefined);
});
test('cancel discards local recording and performs no upload',async()=>{
 const f=fixture(),s=startUnifiedDictation(f.options);await f.captureStarted;await Promise.resolve();s.cancel();
 await assert.rejects(s.finished,/voice_cancelled/);assert.equal(f.calls.length,1);
});
test('profile change before final response prevents insertion',async()=>{
 const f=fixture(),original=f.options.fetcher;
 f.options.fetcher=async(...args)=>{const r=await original(...args);if(f.calls.length===2)f.invalidate();return r};
 const s=startUnifiedDictation(f.options);await f.captureStarted;await Promise.resolve();s.stop();
 await assert.rejects(s.finished,/voice_cancelled/);assert.equal(f.calls.length,2);
});
test('mismatched or unconfirmed transcript is rejected',async()=>{
 const f=fixture(),original=f.options.fetcher;
 f.options.fetcher=async(...args)=>{const r=await original(...args);return f.calls.length===2?Response.json({requestId:'foreign',sessionClosed:true,text:'wrong'}):r};
 const s=startUnifiedDictation(f.options);await f.captureStarted;await Promise.resolve();s.stop();
 await assert.rejects(s.finished,/voice_transcript_invalid/);
});
