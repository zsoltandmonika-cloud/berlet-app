// Generate the official GPT-Live audition session payload offline.
// No credentials, connection, inference, or files written by default.
import {readFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
export function makeAudition(spec,candidateId,voiceId){
 if(!spec||!Array.isArray(spec.candidates)||typeof spec.sample!=='string')throw Error('invalid_spec');
 const c=spec.candidates.find(x=>x.id===candidateId);
 if(!c||typeof c.request?.prompt!=='string'||typeof voiceId!=='string'||!/^voice_[A-Za-z0-9_-]{1,200}$/.test(voiceId))throw Error('invalid_candidate_or_voice_id');
 return {
  endpoint:'wss://api.openai.com/v1/live/sessions',
  event:{type:'session.start',session:{
   model:'gpt-live-1.2',
   audio:{format:{type:'audio/pcm',rate:24000},output:{voice:{id:voiceId}}},
   instructions:c.request.prompt+' Speak Hungarian. This is a synthetic voice audition, not a conversation. Do not delegate, search, or invoke tools. Read the supplied sample once, then pause and listen.',
   input:[{type:'message',role:'developer',content:[{type:'input_text',text:'Begin immediately. Read this Hungarian passage exactly once, without an introduction or commentary, then pause and listen: '+spec.sample}]}]
  }},
  clientPolicy:{maxConnectionSeconds:45,maxOutputAudioSeconds:35,sendSyntheticSilenceOnly:true,noMicrophone:true,noAutomaticRetry:true,requireSessionClosed:true,requireHumanReview:true,aiGeneratedDisclosure:true},
  expectedTranscript:spec.sample
 };
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
 const [id,voiceId,...extra]=process.argv.slice(2);
 if(!id||!voiceId||extra.length)throw Error('Usage: node prepare-audition-v1.mjs <candidate-id> <provider-voice-id>');
 const spec=JSON.parse(await readFile(new URL('./rebel-lena-voice-dna-v1.json',import.meta.url),'utf8'));
 console.log(JSON.stringify(makeAudition(spec,id,voiceId),null,2));
}
