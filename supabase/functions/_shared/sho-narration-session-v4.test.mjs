import test from 'node:test';
import assert from 'node:assert/strict';
import {Buffer} from 'node:buffer';
import {createNarrationReceiver,prepareNarrationSession} from './sho-narration-session-v4.mjs';
const voiceId='voice_fixture_v4';
const text=('A mai eredmény 42 pont. A következő lépés ellenőrzése fontos.\n\n'+
 'A második bekezdés 12,5 százalékos eltérést jelez. A méréseket külön kell értékelni.\n\n').repeat(4).trim();
const started={type:'session.started',session:{id:'fixture_session',model:'gpt-live-1.2',audio:{format:{type:'audio/pcm',rate:24000},output:{voice:{id:voiceId}}}}};
const audio={type:'session.output_audio.delta',delta:Buffer.alloc(4800).toString('base64')};
const closed={type:'session.closed',reason:'close_requested',session:{id:'fixture_session'},usage:{seconds:18}};
const make=opts=>createNarrationReceiver({voiceId,text,maxSeconds:30,...opts});
test('coherent passage exceeds previous fragment limit, preserves paragraphs and signature',()=>{
 const p=prepareNarrationSession({voiceId,text,maxSeconds:30});assert.ok(text.length>260);
 assert.equal(p.start.session.input[1].content[0].text,text);
 assert.equal(p.start.session.audio.output.voice.id,voiceId);
 assert.equal(p.start.session.model,'gpt-live-1.2');assert.equal(p.start.session.store,false);
 assert.equal(p.start.session.input[1].role,'user');
});
test('single start, ordered audio, explicit close and confirmed usage',()=>{
 let time=0;const frames=[];const s=make({now:()=>time,onAudio:b=>frames.push(b.length)});
 s.accept(started);time=400;s.accept(audio);
 s.accept({type:'session.output_transcript.delta',delta:text.slice(0,200)});
 s.accept(audio);s.accept({type:'session.output_transcript.delta',delta:text.slice(200)});
 assert.equal(s.transcriptMatches,true);assert.deepEqual(s.closeRequest(),{type:'session.close'});
 s.accept(closed);assert.deepEqual(frames,[4800,4800]);assert.deepEqual(s.result(),{sessionClosed:true,usageSeconds:18,audioSeconds:.2,firstAudioMs:400,transcriptExact:true,humanReviewRequired:true});
});
test('changed transcript is not represented as exact or automatically retried',()=>{
 const s=make();s.accept(started);s.accept(audio);s.accept({type:'session.output_transcript.delta',delta:'Más szöveg.'});s.closeRequest();s.accept(closed);
 assert.equal(s.result().transcriptExact,false);assert.equal(s.result().humanReviewRequired,true);
});
test('invalid voice, unsolicited delegation and audio before confirmation fail closed',()=>{
 const wrong=make();assert.throws(()=>wrong.accept({...started,session:{...started.session,model:'other'}}),/session_identity_mismatch/);
 const deleg=make();deleg.accept(started);assert.throws(()=>deleg.accept({type:'session.delegation.created'}),/unexpected_delegation/);
 const early=make();assert.throws(()=>early.accept(audio),/invalid_audio/);
});
test('no close acknowledgement, wrong reason, wrong identity or excessive usage cannot succeed',()=>{
 const s=make();s.accept(started);s.accept(audio);s.closeRequest();assert.throws(()=>s.result(),/session_incomplete/);
 for(const event of [{...closed,reason:'connection_lost'},{...closed,session:{id:'other'}},{...closed,usage:{seconds:31}}]){
  const p=make();p.accept(started);p.accept(audio);p.closeRequest();assert.throws(()=>p.accept(event),/finalization_unconfirmed/);
 }
});
test('duration and payload boundaries are explicit, not a document truncation',()=>{
 assert.throws(()=>prepareNarrationSession({voiceId,text,maxSeconds:121}),/invalid_reserved_duration/);
 assert.throws(()=>prepareNarrationSession({voiceId,text:'a'.repeat(8193),maxSeconds:30}),/invalid_passage/);
 let time=0;const s=make({now:()=>time});s.accept(started);time=30001;assert.throws(()=>s.accept(audio),/reserved_duration_exceeded/);
});
