import test from 'node:test';
import assert from 'node:assert/strict';
import {models,limits,validateStatusRequest,transcriptionSession,createTranscriptionTurn,insertDictation} from './sho-voice-foundation-v1.mjs';
function ready(){const sent=[],deltas=[];const turn=createTranscriptionTurn(m=>sent.push(m),d=>deltas.push(d));turn.configure();turn.event({type:'session.updated'});return {turn,sent,deltas}}
test('strict read-only profile request',()=>{assert.deepEqual(validateStatusRequest({action:'status',profile:'m'}),{action:'status',profile:'m'});for(const v of [null,{action:'generate',profile:'z'},{action:'status',profile:'x'},{action:'status',profile:'z',model:'other'}])assert.throws(()=>validateStatusRequest(v))});
test('dedicated transcription protocol',()=>{const s=transcriptionSession();assert.equal(s.session.type,'transcription');assert.equal(s.session.audio.input.transcription.model,models.input);assert.equal(s.session.audio.input.turn_detection,null);assert.equal(s.session.audio.input.format.rate,24000)});
test('commit associates out-of-order final by item id',()=>{const {turn,sent}=ready();turn.append(new Uint8Array(9600));turn.commit();assert.equal(sent.at(-1).type,'input_audio_buffer.commit');turn.event({type:'conversation.item.input_audio_transcription.completed',item_id:'other',content_index:0,transcript:'wrong'});turn.event({type:'conversation.item.input_audio_transcription.completed',item_id:'correct',content_index:0,transcript:'Jó reggelt!'});assert.deepEqual(turn.event({type:'input_audio_buffer.committed',item_id:'correct'}),{text:'Jó reggelt!',seconds:.2,itemId:'correct'});assert.equal(turn.state(),'complete')});
test('bounds and invalid transitions',()=>{const {turn}=ready();assert.throws(()=>turn.append(new Uint8Array(3)));const a=ready().turn;for(let i=0;i<limits.maxAudioSeconds*5;i++)a.append(new Uint8Array(9600));assert.throws(()=>a.append(new Uint8Array(9600)),/audio_limit/);assert.throws(()=>ready().turn.commit(),/invalid_commit/)});
test('cancel and provider failure fail closed',()=>{const a=ready().turn;a.cancel();assert.equal(a.state(),'failed');assert.throws(()=>a.append(new Uint8Array(9600)));const b=ready().turn;assert.throws(()=>b.event({type:'error'}),/provider_error/)});
test('insert only selected text; no submission',()=>{assert.deepEqual(insertDictation({value:'A régi szöveg',start:2,end:6,text:'friss',maxLength:100}),{value:'A friss szöveg',caret:7});assert.throws(()=>insertDictation({value:'a',start:1,end:1,text:'bc',maxLength:2}),/dictation_too_long/)});

test('ignore uncommitted and foreign partial transcripts',()=>{
 const {turn,deltas}=ready();
 const d=(id,delta)=>({type:'conversation.item.input_audio_transcription.delta',item_id:id,content_index:0,delta});
 turn.event(d('old','stale'));
 turn.event({type:'conversation.item.input_audio_transcription.completed',item_id:'old',content_index:0,transcript:'stale'});
 turn.append(new Uint8Array(9600));turn.commit();
 turn.event(d('foreign','wrong'));turn.event(d('correct','early'));
 assert.deepEqual(deltas,[]);
 turn.event({type:'input_audio_buffer.committed',item_id:'correct'});
 turn.event(d('foreign','wrong'));turn.event(d('correct','Jó '));turn.event(d('correct','napot!'));
 assert.deepEqual(deltas,['Jó ','napot!']);
 assert.equal(turn.event({type:'conversation.item.input_audio_transcription.completed',item_id:'correct',content_index:0,transcript:'Jó napot!'}).text,'Jó napot!');
 turn.cancel();assert.equal(turn.event(d('correct','late')),null);
});
test('bound correlated partial transcript and discard results on cancellation',()=>{
 const {turn}=ready();turn.append(new Uint8Array(9600));turn.commit();
 turn.event({type:'input_audio_buffer.committed',item_id:'correct'});
 assert.throws(()=>turn.event({type:'conversation.item.input_audio_transcription.delta',item_id:'correct',content_index:0,delta:'x'.repeat(limits.maxTranscriptChars+1)}),/transcript_limit/);
 assert.equal(turn.state(),'failed');
});

test('shared HU/EN language hints use current plural API field',()=>{const t=transcriptionSession().session.audio.input.transcription;assert.deepEqual(t.languages,['hu','en']);assert.equal(t.language,undefined)});
