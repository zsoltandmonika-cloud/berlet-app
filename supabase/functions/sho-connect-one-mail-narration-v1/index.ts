// One-shot synthetic audio only. No mailbox, no credential output.
import WS from 'npm:ws@8.18.3';
const origin='https://zsoltandmonika-cloud.github.io';
const model='gpt-realtime-2.1-mini';
const headers={'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Methods':'POST, OPTIONS','Access-Control-Allow-Headers':'authorization, apikey, content-type, x-client-info','Cache-Control':'private, no-store','Vary':'Origin'};
const json=(data:unknown,status=200)=>Response.json(data,{status,headers});
const sample="Tárgy: Pénteki projektmegbeszélés. Szia Zsolt! A pénteki megbeszélés tíz órakor kezdődik. Kérlek, csütörtök délutánig küldd el a jóváhagyott jelentést. Köszönöm, a projektcsapat.";
const divider='A levél vége. Léna megjegyzése.';
const norm=(s:string)=>s.normalize('NFC').toLocaleLowerCase('hu-HU').replace(/[^\p{L}\p{N}]+/gu,' ').trim();
function assess(transcript:string){const normalized=norm(transcript),mark=norm(divider),i=normalized.indexOf(mark),mail=i>=0?normalized.slice(0,i).trim():normalized;return {transcriptMailExact:mail===norm(sample),commentSeparated:i>=0&&normalized.slice(i+mark.length).trim().length>0,commentaryWordCount:i>=0?normalized.slice(i+mark.length).trim().split(/\s+/).filter(Boolean).length:0};}

const cap=24000*2*40;
function wav(pcm:Uint8Array){
 const a=new Uint8Array(44+pcm.length),d=new DataView(a.buffer),t=new TextEncoder();
 a.set(t.encode('RIFF'),0);d.setUint32(4,a.length-8,true);a.set(t.encode('WAVEfmt '),8);d.setUint32(16,16,true);d.setUint16(20,1,true);d.setUint16(22,1,true);d.setUint32(24,24000,true);d.setUint32(28,48000,true);d.setUint16(32,2,true);d.setUint16(34,16,true);a.set(t.encode('data'),36);d.setUint32(40,pcm.length,true);a.set(pcm,44);return a;
}
function generate(key:string,voice:string){
 return new Promise<{audioBase64:string,seconds:number,transcript:string,usage:unknown}>((resolve,reject)=>{
  const chunks:Uint8Array[]=[];let n=0,sent=false,done=false,transcript='',ws:WS|undefined;
  const timer=setTimeout(()=>finish('provider_timeout'),45000);
  function finish(error?:string,result?:{audioBase64:string,seconds:number,transcript:string,usage:unknown}){if(done)return;done=true;clearTimeout(timer);try{ws?.terminate()}catch{};if(error||!result)reject(new Error(error||'incomplete'));else resolve(result);}
  try{ws=new WS('wss://api.openai.com/v1/realtime?model='+encodeURIComponent(model),{headers:{Authorization:'Bearer '+key},handshakeTimeout:12000,perMessageDeflate:false,maxPayload:4*1024*1024,followRedirects:false});}catch{finish('websocket_init_failed');return}
  if(!ws){finish('websocket_init_failed');return}
  const send=(o:unknown)=>ws!.send(JSON.stringify(o));
  ws.on('open',()=>{try{send({type:'session.update',session:{type:'realtime',model,output_modalities:['audio'],audio:{output:{voice,format:{type:'audio/pcm',rate:24000}}},reasoning:{effort:'minimal'},max_output_tokens:768,tools:[],tool_choice:'none',instructions:"Beszélj magyarul, természetesen, közvetlenül, kissé vagány, intelligens Rebel stílusban, normál tempóval. A felhasználói szöveg mesterséges e-mail. Először olvasd fel szó szerint az egész levelet, a tárgytól az aláírásig. Ne egészítsd ki, ne rövidítsd, ne változtass rajta. Utána tarts rövid szünetet és mondd ki pontosan: A levél vége. Léna megjegyzése. Ezután fűzz hozzá egy vagy két rövid, önálló, maximum húsz szavas, enyhén humoros, hasznos magyar megjegyzést a határidőről. A kommentár ne adjon hozzá nem igazolt tényt, ne ígérjen műveletet, és ne legyen sértő. Ne adj más bevezetőt vagy lezárást."}})}catch{finish('session_update_failed')}});
  ws.on('error',()=>finish('websocket_connection_failed'));
  ws.on('unexpected-response',(req,res)=>{const status=res.statusCode||0;res.destroy();req.destroy();finish('websocket_http_'+status)});
  ws.on('close',()=>finish('websocket_closed_early'));
  ws.on('message',raw=>{if(done)return;try{
   const m=JSON.parse(raw.toString());
   if(m.type==='error'){const c=String(m.error?.code||m.error?.type||'provider_error');finish(/^[a-z0-9_]{1,80}$/i.test(c)?c:'provider_error');return}
   if(m.type==='session.updated'&&!sent){sent=true;send({type:'conversation.item.create',item:{type:'message',role:'user',content:[{type:'input_text',text:sample}]}});send({type:'response.create',response:{output_modalities:['audio']}})}
   if(m.type==='response.output_audio.delta'){const s=atob(m.delta);n+=s.length;if(n>cap){finish('audio_limit_exceeded');return}chunks.push(Uint8Array.from(s,c=>c.charCodeAt(0)))}
   if(m.type==='response.output_audio_transcript.done')transcript+=String(m.transcript||'');
   if(m.type==='response.done'){
    if(m.response?.status!=='completed'||!sent||n<4800||n%2||!transcript.trim()){finish('incomplete_audio');return}
    const pcm=new Uint8Array(n);let offset=0;for(const c of chunks){pcm.set(c,offset);offset+=c.length}
    const w=wav(pcm);let binary='';for(let i=0;i<w.length;i+=16384)binary+=String.fromCharCode(...w.subarray(i,i+16384));
    const u=m.response.usage;
    const usage=u?{input_tokens:u.input_tokens,output_tokens:u.output_tokens,total_tokens:u.total_tokens,input_token_details:u.input_token_details,output_token_details:u.output_token_details}:null;
    finish(undefined,{audioBase64:btoa(binary),seconds:n/48000,transcript,usage});
   }
  }catch{finish('invalid_provider_event')}});
 });
}
async function handler(req:Request){
 if(req.method==='OPTIONS')return new Response(null,{status:204,headers});
 if(req.method!=='POST'||req.headers.get('origin')!==origin)return json({error:'Tiltott kérés'},403);
 const auth=req.headers.get('authorization')||'';
 if(!auth.startsWith('Bearer '))return json({error:'SHO-bejelentkezés szükséges'},401);
 const body=await req.text();
 if(body.length>100)return json({error:'Hibás kérés'},400);
 let data;try{data=JSON.parse(body)}catch{return json({error:'Hibás kérés'},400)}
 if(!data||typeof data!=='object'||Object.keys(data).length!==3||data.profile!=='z'||data.voice!=='marin'||!['load','generate'].includes(data.action))return json({error:'Hibás profil'},400);
 const base=Deno.env.get('SUPABASE_URL'),service=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY'),anon=Deno.env.get('SUPABASE_ANON_KEY');
 if(!base||!service||!anon)return json({error:'Szerverkonfiguráció hiányos'},503);
 const who=await fetch(base+'/auth/v1/user',{headers:{authorization:auth,apikey:anon},signal:AbortSignal.timeout(6000),redirect:'error'});
 if(!who.ok)return json({error:'Jelentkezz be újra a Family Guardban'},401);
 const owner=(await who.json()).id;
 if(typeof owner!=='string'||!owner)return json({error:'Nincs bejelentkezés'},401);
 const r=await fetch(base+'/rest/v1/rpc/sho_lena2_server',{method:'POST',headers:{apikey:service,Authorization:'Bearer '+service,'Content-Type':'application/json'},body:JSON.stringify({p_uid:owner,p_profile:data.profile==='m'?'monika':'zsolt',p_op:'ask',p_value:null}),signal:AbortSignal.timeout(6000),redirect:'error'});
 if(!r.ok)return json({error:'A projektkulcs nem ellenőrizhető'},503);
 const row=await r.json();
 if(!row||row.denied)return json({error:'A profilhoz nincs jogosultságod'},403);
 if(typeof row.credential!=='string'||!row.credential)return json({error:'Nincs beállított projektkulcs'},400);
 const voice=data.voice as string;
 const db=base+'/rest/v1/sho_connect_one_mail_narration_v1';
 const filter='?voice=eq.'+voice+'&owner_id=eq.'+encodeURIComponent(owner);
 const dbHeaders={apikey:service,Authorization:'Bearer '+service,'Content-Type':'application/json'};
 const read=async()=>{const r=await fetch(db+filter+'&select=voice,status,payload,claimed_at,completed_at,error_code',{headers:dbHeaders,redirect:'error',signal:AbortSignal.timeout(10000),cache:'no-store'});if(!r.ok)throw Error('storage_read_failed');const a=await r.json();return a[0]||null;};
 const saved=await read();
 const reply=(record:any)=>record?.status==='ready'?json({...record.payload,stored:true,status:'ready',completedAt:record.completed_at}):json({voice,status:record?.status||'not_started',stored:false,errorCode:record?.error_code||null,inferenceCalls:0});
 if(data.action==='load'||saved)return reply(saved);
 // The old LAB lifetime spending cap is unrelated to the shared prepaid estimate.
// Read the existing billing bridge under the caller's own authorization.
 const ledger=await fetch(base+'/functions/v1/sho-live-credit-bridge-v1',{method:'POST',headers:{apikey:anon,Authorization:auth,'Content-Type':'application/json'},body:JSON.stringify({action:'ledger_status'}),signal:AbortSignal.timeout(25000),redirect:'error'});
 if(!ledger.ok)return json({error:'A központi kreditellenőrzés nem elérhető.',billingHttpStatus:ledger.status},409);
 const credit=await ledger.json();
 // Conservative reserve for this one-shot sample, not a quoted price.
 const reserveNano=250000000;
 const fresh=Date.parse(credit.checkedAt||'');
 if(credit.creditStatus!=='ESTIMATED'||!Number.isSafeInteger(credit.estimatedRemainingNano)||!Number.isFinite(fresh)||Math.abs(Date.now()-fresh)>600000)return json({error:'A központi kreditbecslés hiányzik vagy nem friss.',billingStatus:credit.creditStatus||'UNAVAILABLE',billingReason:credit.reason||null},409);
 if(credit.estimatedRemainingNano<reserveNano)return json({error:'A rövid hangpróbához legalább 0,25 USD becsült szabad keret szükséges.',estimatedRemainingUsd:credit.estimatedRemainingNano/1e9},409);
 // One global claim per voice; payload can only be read by the authenticated owner.
 const claim=await fetch(db,{method:'POST',headers:{...dbHeaders,Prefer:'return=minimal'},body:JSON.stringify({voice,owner_id:owner,status:'generating'}),signal:AbortSignal.timeout(10000),redirect:'error'});
 if(!claim.ok){try{await claim.body?.cancel()}catch{};if(claim.status===409){const r=await read();return r?reply(r):json({error:'A minta már lefoglalt. Nincs új hívás.'},409)}return json({error:'Foglalás sikertelen, nincs AI-hívás.',claimHttpStatus:claim.status},409)}
 const update=async(record:unknown)=>{const r=await fetch(db+filter+'&status=eq.generating',{method:'PATCH',headers:{...dbHeaders,Prefer:'return=representation'},body:JSON.stringify(record),signal:AbortSignal.timeout(15000),redirect:'error'});if(!r.ok){await r.body?.cancel();throw Error('storage_write_failed')}const a=await r.json();if(!Array.isArray(a)||a.length!==1)throw Error('storage_write_failed');return a[0];};
 let result;
 try{result=await generate(row.credential,voice)}catch(e){const c=e instanceof Error?e.message:'provider_error',errorCode=/^[a-z0-9_]{1,80}$/i.test(c)?c:'provider_error';try{await update({status:'failed',error_code:errorCode,completed_at:new Date().toISOString()})}catch{};return json({error:'Hangpróba sikertelen, nincs automatikus ismétlés.',code:errorCode},502)}
 const payload={model,voice,scenario:'mail-narration-v1',expected:sample,divider,...result,...assess(result.transcript),aiGenerated:true,localAccounting:false};
 try{
  await update({status:'ready',payload,completed_at:new Date().toISOString()});
  const verified=await read();
  if(verified?.status!=='ready'||verified.payload?.audioBase64!==result.audioBase64)throw Error('storage_readback_failed');
  return reply(verified);
 }catch{
  // Never regenerate if persistence fails. Return the original audio for manual backup.
  return json({...payload,stored:false,status:'save_unverified',warning:'A mentés nem igazolható. Töltsd le a WAV-ot, ne generáld újra.'});
 }
}
Deno.serve(req=>handler(req).catch(()=>json({error:'A Voice Lab kérés nem fejeződött be. Nincs automatikus ismétlés.'},503)));
