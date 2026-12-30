/* Shared field adapter for existing SHO microphone controls.
 * Reuses the existing authenticated client, central voice service and ledger.
 * No automatic save/send; normal field input semantics remain available. */
(function(w,d){
'use strict';
const base=new URL('.',d.currentScript.src),server='https://vhsrupphzcjkdrusonzh.supabase.co';
let loaded=null,active=null,gauge=null,gaugeClient=null,gaugeMeter=null;const subscriptions=new WeakSet();
function sessionId(token){try{const p=token.split('.')[1].replace(/-/g,'+').replace(/_/g,'/');return JSON.parse(w.atob(p)).session_id||null}catch{return null}}
const profile=()=>{try{return w.localStorage.getItem('hh-profile')==='m'?'m':'z'}catch{return 'z'}};
async function identity(client,p,allowed){
 if(!client?.auth||!['z','m'].includes(p)||profile()!==p||!allowed())return null;
 const s=(await client.auth.getSession())?.data?.session;
 if(!s?.user?.id||!s.access_token||profile()!==p||!allowed())return null;
 const verified=await client.auth.getUser(s.access_token);
 if(verified?.error||verified?.data?.user?.id!==s.user.id||profile()!==p||!allowed())return null;
 const sid=sessionId(s.access_token);if(!sid)return null;return {owner:s.user.id,profile:p,token:s.access_token,sessionId:sid};
}
function load(){return loaded??=import(new URL('../voice-lab/voice-input-client-v1.mjs?v=1',base).href)}
function mountGauge(client,host=null){
 if(!client?.auth||!w.SHOCostGauge||!w.HH_CENTRAL_VAULT?.publishableKey)return;
 const target=host?.isConnected&&host.open&&typeof host.append==='function'?host:d.body;
 if(gaugeClient===client&&gauge){if(gaugeMeter.parentElement!==target)target.append(gaugeMeter);return;}
 gauge?.stop();gaugeMeter?.remove();gaugeClient=client;
 gaugeMeter=d.createElement('div');target.append(gaugeMeter);
 gauge=w.SHOCostGauge.attach({client,server,publishableKey:w.HH_CENTRAL_VAULT.publishableKey,meter:gaugeMeter});
 if(!gauge){gaugeMeter.remove();gaugeMeter=null;}
}
function unmountGauge(){gauge?.stop();gaugeMeter?.remove();gauge=null;gaugeMeter=null;gaugeClient=null;}
function insert({value,start,end,max,transcript}){
 if(typeof transcript!=='string'||!transcript.trim()||transcript.includes('\0')||!Number.isInteger(start)||!Number.isInteger(end)||start<0||end<start||end>value.length)throw Error('voice_field_changed');
 if(max>=0&&value.length-(end-start)+transcript.length>max)throw Error('voice_field_limit');
 return value.slice(0,start)+transcript+value.slice(end);
}
function cancel(){if(active){active.cancelled=true;active.turn?.cancel()}}
function stop(){if(active){if(active.turn)active.turn.stop();else cancel()}}
function bind({button,input,client,allowed=()=>true,report=()=>{},className='listening',valid=()=>true,afterInput=()=>{},onBusy=()=>{},max,replace=false,stopButton=null,begin=null,gaugeHost=null,manageGauge=true,bindClick=true}){
 if(!button||!input||typeof client!=='function')return null;
 const allowedNow=()=>allowed()&&valid()&&input.isConnected&&button.isConnected&&!d.hidden;
 const refreshGauge=()=>{if(manageGauge&&allowed())mountGauge(client(),typeof gaugeHost==='function'?gaugeHost():null)};
 const sync=(busy)=>{button.classList.toggle(className,busy);button.setAttribute('aria-pressed',String(busy));if(stopButton)stopButton.disabled=!busy;onBusy(busy)};
 async function toggle(){
  if(active){if(active.button===button)stop();else report('Előbb fejezd be a másik diktálást.');return}
  if(!allowedNow()||input.disabled||input.readOnly){report('A diktáláshoz ellenőrzött bejelentkezés szükséges.');return}
  const api=client(),p=profile(),initial=input.value,start=replace?0:(input.selectionStart??initial.length),end=replace?initial.length:(input.selectionEnd??start);
  const oldReadOnly=input.readOnly,job={button,input,cancelled:false,turn:null,id:null};active=job;
  const still=()=>active===job&&!job.cancelled&&profile()===p&&allowedNow()&&client()===api&&!input.disabled;
  if(!api?.auth){active=null;report('Bejelentkezés szükséges.');return}
  if(!subscriptions.has(api)){subscriptions.add(api);api.auth.onAuthStateChange?.((event,s)=>{if(active?.id&&(event==='SIGNED_OUT'||!s||s.user?.id!==active.id.owner||sessionId(s.access_token)!==active.id.sessionId))cancel()})}
  input.readOnly=true;sync(true);
  report('Mikrofon ellenőrzése… OpenAI beszédfelismerés; a SHO nem ment hangfelvételt.');
  try{
   const factory=begin??(await load()).startUnifiedDictation;
   if(!still())return;
   job.turn=factory({server,publishableKey:w.HH_CENTRAL_VAULT?.publishableKey,getIdentity:async()=>job.id=await identity(api,p,still),isCurrent:id=>still()&&id.owner===job.id?.owner&&id.profile===p,onState:s=>{if(still()&&s==='recording')report('Hallgatlak… Befejezés: mikrofon.');if(still()&&s==='transcribing')report('Beszéd felismerése…')}});
   const spoken=await job.turn.finished;
   if(!still())return;
   const verified=await identity(api,p,still);if(!still()||!verified||verified.owner!==job.id?.owner||verified.sessionId!==job.id?.sessionId)return;
   if(input.value!==initial)throw Error('voice_field_changed');
   const transcript=input.tagName==='INPUT'?spoken.replace(/[\r\n]+/g,' '):spoken;
   const result=insert({value:initial,start,end,max:max??input.maxLength,transcript});
   input.value=result;input.setSelectionRange?.(start+transcript.length,start+transcript.length);
   input.dispatchEvent(new Event('input',{bubbles:true}));afterInput(result);
   report('Diktálás kész. Ellenőrizd a szöveget.');void gauge?.refresh(true);
  }catch(e){if(still())report(e?.name==='NotAllowedError'?'Engedélyezd a mikrofont.':e?.message==='voice_credit_denied'?'A kreditvédelem miatt most nem indítható.':e?.message==='voice_field_limit'?'A diktált szöveg túl hosszú.':'A diktálás nem sikerült. A szöveg változatlan.')}
  finally{input.readOnly=oldReadOnly;if(active===job){active=null;sync(false)}if(job.cancelled&&button.isConnected)report('Diktálás megszakítva.')}
 }
 button.title='Diktálás · OpenAI beszédfelismerés';
 const cancelOwn=()=>{if(active?.button===button)cancel()},stopOwn=()=>{if(active?.button===button)stop()};
 if(bindClick)button.onclick=()=>void toggle();if(stopButton)stopButton.onclick=stopOwn;
 refreshGauge();
 return {refreshGauge,stop:stopOwn,cancel:cancelOwn,toggle};
}
w.addEventListener('pagehide',cancel);w.addEventListener('storage',e=>{if(!e.key||e.key==='hh-profile'||e.key==='hh-guardian-family-auth-v785')cancel()});
d.addEventListener('visibilitychange',()=>{if(d.hidden)cancel()});
d.addEventListener('keydown',e=>{if(e.key==='Escape')cancel()});
w.SHOFieldVoice=Object.freeze({bind,cancel,stop,mountGauge,unmountGauge,insert});
})(window,document);
