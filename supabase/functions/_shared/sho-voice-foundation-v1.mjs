// Pure shared Voice Foundation contract. No paid calls or secrets.
export const models=Object.freeze({"input":"gpt-live-transcribe","output":"gpt-realtime-2.1-mini","signature":"gpt-live-1.2"});
export const limits=Object.freeze({"sampleRate":24000,"maxAudioSeconds":60,"maxChunkBytes":9600,"minAudioBytes":4800,"maxTranscriptChars":16000});
export function validateStatusRequest(value){
 if(!value||typeof value!=="object"||Array.isArray(value)||Object.keys(value).length!==2||value.action!=="status"||!["z","m"].includes(value.profile))throw Error("invalid_voice_request");
 return {action:"status",profile:value.profile};
}

export function transcriptionSession(){
 return {type:"session.update",session:{type:"transcription",audio:{input:{format:{type:"audio/pcm",rate:limits.sampleRate},transcription:{model:models.input,languages:["hu","en"]},turn_detection:null}}}};
}

export function createTranscriptionTurn(send,onDelta=()=>{}){
 let phase="initial",bytes=0,itemId=null,result=null,deltaChars=0;
 const pending=new Map(),failed=new Set();
 const fail=(reason)=>{phase="failed";throw Error(reason)};
 function event(m){
  if(phase==="failed")return null;
  if(phase==="complete")return result;
  if(!m||typeof m!=="object")return fail("invalid_provider_event");
  if(m.type==="error")return fail("provider_error");
  if(m.type==="session.updated"&&phase==="configuring"){phase="ready";return null}
  if(phase!=="committing")return null;
  if(m.type==="input_audio_buffer.committed"&&phase==="committing"){
   if(typeof m.item_id!=="string"||!m.item_id)return fail("invalid_item_id");
   if(itemId&&itemId!==m.item_id)return fail("unexpected_commit");
   itemId=m.item_id;
  }
  if(m.type==="conversation.item.input_audio_transcription.delta"&&m.content_index===0&&typeof m.delta==="string"&&typeof m.item_id==="string"){
   if(itemId===m.item_id){deltaChars+=m.delta.length;if(deltaChars>limits.maxTranscriptChars)return fail("transcript_limit");onDelta(m.delta)}
  }
  if(m.type==="conversation.item.input_audio_transcription.completed"&&m.content_index===0&&typeof m.item_id==="string"){
   if(itemId&&m.item_id!==itemId)return null;
   if(typeof m.transcript!=="string"||m.transcript.length>limits.maxTranscriptChars)return fail("invalid_transcript");
   if(pending.size>=8&&!pending.has(m.item_id))return fail("too_many_items");
   pending.set(m.item_id,m.transcript);
  }
  if(m.type==="conversation.item.input_audio_transcription.failed"&&m.content_index===0&&typeof m.item_id==="string"){
   if(itemId&&m.item_id!==itemId)return null;
   if(failed.size>=8&&!failed.has(m.item_id))return fail("too_many_items");
   failed.add(m.item_id);
  }
  if(itemId&&failed.has(itemId))return fail("transcription_failed");
  if(itemId&&pending.has(itemId)){const t=pending.get(itemId);if(!t.trim())return fail("empty_transcript");phase="complete";result={text:t,seconds:bytes/(limits.sampleRate*2),itemId};return result}
  return null;
 }
 return {
  configure(){if(phase!=="initial")return fail("invalid_phase");phase="configuring";send(transcriptionSession())},
  append(chunk){if(phase!=="ready")return fail("invalid_phase");if(!(chunk instanceof Uint8Array)||!chunk.length||chunk.length%2||chunk.length>limits.maxChunkBytes)return fail("invalid_pcm_chunk");if(bytes+chunk.length>limits.sampleRate*2*limits.maxAudioSeconds)return fail("audio_limit");bytes+=chunk.length;let s="";for(const b of chunk)s+=String.fromCharCode(b);send({type:"input_audio_buffer.append",audio:btoa(s)})},
  commit(){if(phase!=="ready"||bytes<limits.minAudioBytes)return fail("invalid_commit");phase="committing";send({type:"input_audio_buffer.commit"})},
  event,
  cancel(){phase="failed";result=null;pending.clear();failed.clear()},
  state(){return phase}
 };
}

export function insertDictation({value,start,end,text,maxLength}){
 if(typeof value!=="string"||typeof text!=="string"||!Number.isInteger(start)||!Number.isInteger(end)||start<0||end<start||end>value.length||!Number.isInteger(maxLength)||maxLength<0||maxLength>16000||text.includes("\0"))throw Error("invalid_dictation");
 const result=value.slice(0,start)+text+value.slice(end);if(result.length>maxLength)throw Error("dictation_too_long");
 return {value:result,caret:start+text.length};
}
