// SHO Budy foreground pilot. No live subscription, implicit authorization or native overlay.
const KIND='sho-connect-one-mail-v1';
const UUID=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const profiles=new Set(['z','m']);
const keys=new Set(['kind','eventId','expiresAt','silent','vibration']);
export function projectBudyPush(raw,now=Date.now()){
 if(!raw||typeof raw!=='object'||Array.isArray(raw)||Object.keys(raw).some(k=>!keys.has(k))||raw.kind!==KIND||typeof raw.eventId!=='string'||!UUID.test(raw.eventId)||!Number.isSafeInteger(raw.expiresAt)||raw.expiresAt<=now||raw.expiresAt>now+60000||typeof raw.silent!=='boolean'||typeof raw.vibration!=='boolean'||raw.silent&&raw.vibration)return null;
 return Object.freeze({kind:KIND,eventId:raw.eventId.toLowerCase(),expiresAt:raw.expiresAt,silent:raw.silent,vibration:raw.vibration});
}
export function createBudyBatch({now=Date.now}={}){
 const seen=new Map();let batch=null;
 return Object.freeze({
  offer(raw,profile){
   const t=now(),event=projectBudyPush(raw,t);if(!event||!profiles.has(profile))return null;
   for(const [id,expiry] of seen)if(expiry<=t)seen.delete(id);
   const key=profile+':'+event.eventId;if(seen.has(key)||seen.size>=256)return null;
   seen.set(key,event.expiresAt);
   if(!batch||batch.profile!==profile)batch={profile,count:0,latest:null,soundPlayed:false};
   batch.count++;batch.latest=event;
   return Object.freeze({...batch});
  },
  current(){return batch?Object.freeze({...batch}):null},
  markSound(){if(batch)batch.soundPlayed=true},
  clear(){batch=null}
 });
}
// Caller MUST provide a server-backed authorization check and exact-message opener.
// A boolean from a local profile preference alone is NOT an authorization check.
export function mountBudyIndicator({doc=globalThis.document,win=globalThis.window,profile,authorize,openMessage,avatarUrl,soundUrl,enabled=()=>false,soundEnabled=()=>false,onError=()=>{},duration=5000}={}){
 if(!doc?.body||!win||typeof profile!=='function'||typeof authorize!=='function'||typeof openMessage!=='function'||typeof avatarUrl!=='string'||!avatarUrl||typeof soundUrl!=='string'||!soundUrl)throw Error('budy_configuration_required');
 const assets=[avatarUrl,soundUrl].map(v=>new URL(v,win.location.href));
 if(assets.some(u=>u.origin!==win.location.origin||!['https:','http:'].includes(u.protocol)))throw Error('budy_invalid_asset');
 const queue=createBudyBatch();let timer=null,disposed=false,audio=null,busy=false;
 const root=doc.createElement('aside');root.className='sho-budy-mail';root.hidden=true;root.setAttribute('aria-label','Budy Mail Indicator');
 const open=doc.createElement('button');open.type='button';open.className='sho-budy-mail-open';
 const img=doc.createElement('img');img.src=assets[0].href;img.alt='';img.draggable=false;
 const badge=doc.createElement('span');badge.className='sho-budy-mail-count';badge.setAttribute('aria-live','polite');
 const close=doc.createElement('button');close.type='button';close.className='sho-budy-mail-close';close.textContent='×';close.setAttribute('aria-label','Bezárás / Dismiss');
 open.append(img,badge);root.append(open,close);doc.body.append(root);
 function stopSound(){if(audio){try{audio.pause()}catch{}audio=null}}
 function hide(){if(timer!==null)win.clearTimeout(timer);timer=null;queue.clear();root.hidden=true;stopSound()}
 function allowed(p){return !disposed&&profiles.has(p)&&profile()===p&&enabled(p)===true&&doc.visibilityState==='visible'}
 function play(p){if(!allowed(p)||soundEnabled(p)!==true)return;try{audio=new win.Audio(assets[1].href);audio.volume=1;Promise.resolve(audio.play()).catch(()=>onError('sound_unavailable'))}catch{onError('sound_unavailable')}}
 close.addEventListener('click',hide);
 open.addEventListener('click',async()=>{
  const b=queue.current();if(busy||!b||!allowed(b.profile)||b.latest.expiresAt<=Date.now()){hide();return}
  busy=true;hide();try{
   // The opener must recheck the authenticated profile, account and event ID server-side.
   if(!allowed(b.profile)||await openMessage({profile:b.profile,eventId:b.latest.eventId})!==true)onError('message_unavailable');
  }catch{onError('message_unavailable')}finally{busy=false}
 });
 function visibility(){if(doc.visibilityState!=='visible')hide()}
 doc.addEventListener('visibilitychange',visibility);
 return Object.freeze({
  async offer(raw){
   const e=projectBudyPush(raw),p=profile();if(!e||!allowed(p))return false;
   try{if(await authorize({profile:p,eventId:e.eventId})!==true||!allowed(p))return false}catch{return false}
   const b=queue.offer(e,p);if(!b)return false;
   root.dataset.profile=p;badge.textContent=String(b.count);open.setAttribute('aria-label',`Új levél / New mail (${b.count})`);root.hidden=false;
   if(!e.silent&&!b.soundPlayed&&soundEnabled(p)===true){queue.markSound();play(p)}
   if(timer!==null)win.clearTimeout(timer);timer=win.setTimeout(hide,Math.min(5000,Math.max(1000,duration)));return true;
  },
  reset:hide,
  dispose(){disposed=true;hide();doc.removeEventListener('visibilitychange',visibility);root.remove()}
 });
}
