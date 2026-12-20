// CR-023. Private owner-bound chat UI; server readiness is authoritative.
// Never persist message content in browser storage, public feeds or logs.
import {createChatTransport,mergeChatRows,messageStatus} from './mission-chat-transport.mjs';
const missions=new Set(['MC-001','MC-002','MC-003']);
const messages={
 login:['Hitelesített kapcsolat szükséges.','Authenticated connection required.'],
 loading:['Privát beszélgetés betöltése…','Loading private conversation…'],
 closed:['A válaszadó motor még nem fogad üzeneteket.','The reply engine is not accepting messages yet.'],
 ready:['A válaszadó motor üzenetet fogad. A válaszidő az aktuális futtatástól függ.','The reply engine accepts messages. Reply time depends on the active runtime.'],
 offline:['Kapcsolat vagy fogadási állapot nem igazolt.','Connection or readiness not verified.'],
 queued:['Válaszra vár','Awaiting reply'],
 answered:['Megválaszolva','Answered'],
 error:['Feldolgozási hiba','Processing error'],
 sending:['Küldés…','Sending…'],
 retry:['A küldés nem igazolt. Ugyanazzal az azonosítóval próbáld újra.','Send unconfirmed. Retry with the same identifier.'],
 user:['Te','You'],assistant:['Léna','Léna'],empty:['Még nincs üzenet.','No messages yet.']
};
export function readinessDeadline(data,now){
 if(!Array.isArray(data)||data.length!==1||data[0]?.accepting!==true)return 0;
 const r=data[0],ttl=Date.parse(r.ready_until)-Date.parse(r.server_now);
 return Number.isFinite(ttl)&&ttl>0?now+Math.min(ttl,30000):0;
}
export function connectMissionChat({client,ownerId,sessionValid,root=document,clock=()=>performance.now()}={}){
 if(typeof client?.rpc!=='function'||typeof sessionValid!=='function')throw Error('CHAT_AUTH_REQUIRED');
 const get=id=>root.getElementById(id);
 const input=get('mc-message-input'),send=get('mc-message-send'),status=get('mc-message-state'),history=get('mc-message-history'),name=get('mc-mission-name');
 if(!input||!send||!status||!history||!name)throw Error('CHAT_UI_REQUIRED');
 const tr=k=>messages[k][root.documentElement.lang==='en'?1:0];
 let closed=false,mission=null,transport=null,off=null,rows=[],gen=0,deadline=0,loaded=false,inFlight=false,refreshing=false,pending=null,state='login';
 const valid=()=>!closed&&sessionValid()===true;
 function ready(){return valid()&&loaded&&!!transport&&clock()<deadline}
 function render(){
  const allowed=ready();
  input.disabled=!allowed||inFlight||!!pending;
  send.disabled=!allowed||inFlight||(!pending&&!input.value.trim());
  status.textContent=tr(inFlight?'sending':pending?'retry':!loaded?state:allowed?'ready':state==='offline'?'offline':'closed');
  history.replaceChildren();
  if(!loaded)return;
  if(!rows.length){const p=root.createElement('p');p.className='empty-note';p.textContent=tr('empty');history.append(p);return}
  for(const row of rows){
   const item=root.createElement('div');item.className='fields';item.style.overflowWrap='anywhere';
   const label=root.createElement('small');label.textContent=(row.sender==='user'?tr('user'):tr('assistant'))+(row.sender==='user'?' · '+tr(messageStatus(row,rows)):row.sender==='error'?' · '+tr('error'):'');
   const body=root.createElement('p');body.textContent=row.body;body.style.whiteSpace='pre-wrap';
   item.append(label,body);history.append(item);
  }
 }
 function reset(){
  ++gen;off?.();off=null;transport=null;rows=[];deadline=0;loaded=false;inFlight=false;refreshing=false;pending=null;input.value='';state='loading';
 }
 async function refresh(n=gen){
  if(!valid()||!transport||refreshing)return;
  refreshing=true;
  const localTransport=transport,localMission=mission;
  try{
   const [r,h]=await Promise.all([client.rpc('sho_mc_chat_readiness',{p_mission_id:localMission}),localTransport.history()]);
   if(n!==gen||!valid())return;
   if(r.error)throw Error('READINESS_UNAVAILABLE');
   deadline=readinessDeadline(r.data,clock());
   rows=mergeChatRows(rows,h,ownerId,localMission);loaded=true;state=deadline>clock()?'ready':'closed';
   if(pending&&rows.some(x=>x.message_id===pending.id&&x.sender==='user'&&x.body===pending.body)){pending=null;input.value=''}
  }catch{if(n===gen){deadline=0;state='offline'}}
  finally{if(n===gen){refreshing=false;render()}}
 }
 function selectMission(){
  const m=name.textContent?.trim().match(/^(MC-00[123])(?:\s|$)/)?.[1];
  if(!valid()||!missions.has(m)){if(mission!==null){reset();mission=null}state='login';render();return}
  if(m===mission)return;
  reset();mission=m;const n=gen;
  transport=createChatTransport(client,ownerId,m);
  off=transport.subscribe(row=>{if(n!==gen||!valid())return;try{rows=mergeChatRows(rows,[row],ownerId,m);render()}catch{deadline=0;state='offline';render()}},s=>{if(n!==gen||!valid())return;if(s==='SUBSCRIBED')void refresh(n);else if(['CLOSED','CHANNEL_ERROR','TIMED_OUT'].includes(s)){deadline=0;state='offline';render()}});
  render();void refresh(n);
 }
 async function submit(){
  if(!ready()||inFlight)return;
  if(!pending){
   const body=input.value.trim();if(!body||[...body].length>4000)return;
   pending={id:crypto.randomUUID(),body};
  }
  const n=gen,request=pending;inFlight=true;render();
  try{
   const row=await transport.send(request);
   if(n!==gen||!valid())return;
   rows=mergeChatRows(rows,[row],ownerId,mission);pending=null;input.value='';
  }catch{if(n===gen){state='offline'}}
  finally{if(n===gen){inFlight=false;render()}}
 }
 const onInput=()=>render(),onSubmit=()=>void submit(),onLang=()=>queueMicrotask(render);
 const onKey=e=>{if(e.key==='Enter'&&!e.isComposing){e.preventDefault();void submit()}};
 const observer=new MutationObserver(selectMission);observer.observe(name,{childList:true,characterData:true,subtree:true});
 input.addEventListener('input',onInput);input.addEventListener('keydown',onKey);send.addEventListener('click',onSubmit);get('language')?.addEventListener('change',onLang);
 const timer=setInterval(()=>{if(!valid()){stop();return}render();void refresh()},15000);
 function stop(){
  if(closed)return;closed=true;reset();mission=null;state='login';clearInterval(timer);observer.disconnect();
  input.removeEventListener('input',onInput);input.removeEventListener('keydown',onKey);send.removeEventListener('click',onSubmit);get('language')?.removeEventListener('change',onLang);render();
 }
 selectMission();return {stop};
}
