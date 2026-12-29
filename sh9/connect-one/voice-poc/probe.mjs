import {mkdir,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
export const MODEL='gpt-realtime-2.1-mini';
export const VOICES=['marin','coral'];
// Synthetic data only. No private mailbox contents, no account writes.
export const SAMPLE='Jó reggelt! Egy fontos levél érkezett a projektcsapattól. A pénteki megbeszélés tíz órakor kezdődik. Kérik, hogy csütörtök délutánig küldjük el a jóváhagyott jelentést. A többi üzenet ráér. Szép napot kívánok!';
export function session(voice){
 if(!VOICES.includes(voice))throw Error('voice_not_allowed');
 return {type:'session.update',session:{type:'realtime',model:MODEL,output_modalities:['audio'],audio:{output:{voice,format:{type:'audio/pcm',rate:24000}}},reasoning:{effort:'minimal'},max_output_tokens:512,tools:[],tool_choice:'none',instructions:'Olvasd fel szó szerint az alábbi magyar mintaszöveget. Természetes, meleg, nyugodt, felnőtt női jellegű előadás, pontos magyar kiejtés, normál tempó. Ne adj hozzá köszönést, magyarázatot vagy más szavakat.'}};
}
export function wav(pcm){
 if(!Buffer.isBuffer(pcm)||!pcm.length||pcm.length%2)throw Error('invalid_pcm');
 const h=Buffer.alloc(44);h.write('RIFF',0);h.writeUInt32LE(36+pcm.length,4);h.write('WAVEfmt ',8);h.writeUInt32LE(16,16);h.writeUInt16LE(1,20);h.writeUInt16LE(1,22);h.writeUInt32LE(24000,24);h.writeUInt32LE(48000,28);h.writeUInt16LE(2,32);h.writeUInt16LE(16,34);h.write('data',36);h.writeUInt32LE(pcm.length,40);return Buffer.concat([h,pcm]);
}
export function probe(voice,key,WS=globalThis.WebSocket){
 return new Promise((ok,fail)=>{
   const chunks=[];let bytes=0,transcript='',sent=false,settled=false,ws;
   const finish=(err,result)=>{if(settled)return;settled=true;clearTimeout(timer);try{ws?.close()}catch{};if(err)fail(err);else ok(result)};
   const timer=setTimeout(()=>finish(Error('probe_timeout')),45000);
   try{ws=new WS('wss://api.openai.com/v1/realtime?model='+MODEL,{headers:{Authorization:'Bearer '+key}})}catch{finish(Error('websocket_init_failed'));return}
   const send=o=>ws.send(JSON.stringify(o));
   ws.addEventListener('open',()=>send(session(voice)));
   ws.addEventListener('error',()=>finish(Error('websocket_connection_failed')));
   ws.addEventListener('close',()=>finish(Error('websocket_closed_before_completed')));
   ws.addEventListener('message',ev=>{
    try{
     const e=JSON.parse(ev.data);
     if(e.type==='error'){const code=String(e.error?.code||e.error?.type||'provider_error');return finish(Error(/^[a-z0-9_]{1,80}$/i.test(code)?code:'provider_error'))}
     if(e.type==='session.updated'&&!sent){sent=true;send({type:'conversation.item.create',item:{type:'message',role:'user',content:[{type:'input_text',text:SAMPLE}]}});send({type:'response.create',response:{output_modalities:['audio']}})}
     if(e.type==='response.output_audio.delta'){const b=Buffer.from(e.delta,'base64');bytes+=b.length;if(bytes>24000*2*40)return finish(Error('audio_limit_exceeded'));chunks.push(b)}
     if(e.type==='response.output_audio_transcript.done')transcript=e.transcript||'';
     if(e.type==='response.done'){
       if(e.response?.status!=='completed'||!sent||bytes<4800||!transcript.trim())return finish(Error('incomplete_audio'));
       const pcm=Buffer.concat(chunks);return finish(null,{wav:wav(pcm),seconds:pcm.length/48000,transcript,usage:e.response.usage??null})
     }
    }catch{finish(Error('invalid_provider_event'))}
   });
 });
}
async function selftest(){
 assert.equal(session('marin').session.audio.output.format.rate,24000);
 assert.throws(()=>session('sol'),/voice_not_allowed/);
 const audio=wav(Buffer.alloc(48000));assert.equal(audio.toString('ascii',0,4),'RIFF');assert.equal(audio.readUInt32LE(24),24000);assert.equal(audio.readUInt32LE(40),48000);
 class MockWS extends EventTarget{constructor(url,opts){super();assert.ok(url.startsWith('wss://api.openai.com/'));assert.equal(opts.headers.Authorization,'Bearer fake-test-key');queueMicrotask(()=>this.dispatchEvent(new Event('open')))} close(){} emit(e){queueMicrotask(()=>this.dispatchEvent(new MessageEvent('message',{data:JSON.stringify(e)})))} send(s){let e=JSON.parse(s);if(e.type==='session.update')this.emit({type:'session.updated'});if(e.type==='response.create'){this.emit({type:'response.output_audio.delta',delta:Buffer.alloc(48000).toString('base64')});this.emit({type:'response.output_audio_transcript.done',transcript:SAMPLE});this.emit({type:'response.done',response:{status:'completed',usage:{}}})}}}
 const r=await probe('marin','fake-test-key',MockWS);assert.equal(r.seconds,1);assert.equal(r.transcript,SAMPLE);console.log('VOICE_POC_OFFLINE=PASS');
}
async function main(){
 if(process.argv.includes('--self-test'))return selftest();
 const key=process.env.OPENAI_API_KEY;
 if(!key){console.log('VOICE_POC_BLOCKED=OPENAI_API_KEY_NOT_IN_ENV');process.exitCode=2;return}
 const voice=process.argv[2]||'marin';if(!VOICES.includes(voice))throw Error('voice_not_allowed');
 const dir=resolve(process.argv[3]||'voice-poc-output');await mkdir(dir,{recursive:true,mode:0o700});
 const result=await probe(voice,key);
 await writeFile(resolve(dir,voice+'.wav'),result.wav,{mode:0o600,flag:'wx'});
 await writeFile(resolve(dir,voice+'.json'),JSON.stringify({model:MODEL,voice,seconds:result.seconds,expected:SAMPLE,transcript:result.transcript,usage:result.usage},null,2),{mode:0o600,flag:'wx'});
 console.log('VOICE_POC_PROVIDER=PASS '+voice+' '+result.seconds.toFixed(2)+'s '+resolve(dir,voice+'.wav'));
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href)main().catch(e=>{console.error('VOICE_POC_FAILED='+String(e.message).replace(/[^a-zA-Z0-9_ .-]/g,'').slice(0,100));process.exitCode=1});
