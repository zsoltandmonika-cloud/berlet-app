import {projectBudyPush} from './budy-mail-indicator-v1.mjs';
// Opaque event handoff. No mail content or provider IDs in notification URLs.
const UUID=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const profiles=new Set(['z','m']), providers=new Set(['gmail','outlook','m365']);
export const BUDY_RELAY='sho-budy-mail-relay-v1';
export function eventId(value){return typeof value==='string'&&UUID.test(value)?value.toLowerCase():null}
export function eventHash(id){const valid=eventId(id);return valid?'#sho-budy-event-'+valid:''}
export function parseEventHash(hash){const prefix='#sho-budy-event-';return typeof hash==='string'&&hash.startsWith(prefix)?eventId(hash.slice(prefix.length)):null}
export function consumeEventHash({location,history}){
 const id=parseEventHash(location.hash);
 if(typeof location.hash==='string'&&location.hash.startsWith('#sho-budy-event-')){try{history.replaceState(history.state,'',location.pathname+location.search)}catch{}}
 return id;
}
// Must be called only on a response from the authenticated runtime, never on a push.
export function projectResolvedMail(raw,{profile,id,connections}){
 const valid=eventId(id);
 if(!valid||!profiles.has(profile)||!raw||Object.keys(raw).sort().join(',')!=='connectionId,eventId,itemId,kind,profile,provider'||raw.kind!=='mail'||eventId(raw.eventId)!==valid||raw.profile!==profile||!providers.has(raw.provider)||!eventId(raw.connectionId)||typeof raw.itemId!=='string'||!raw.itemId.trim()||raw.itemId.length>512||/[\x00-\x1f\x7f]/.test(raw.itemId)||!Array.isArray(connections))return null;
 const connection=connections.find(c=>c.profile===profile&&c.provider===raw.provider&&c.connectionId===raw.connectionId&&c.status==='active');
 return connection?{connection,itemId:raw.itemId}:null;
}
// SW retains its regular OS notification and sound. Foreground UI is visual-only
// when fed by this relay, preventing double audio. Custom sound needs native channel.
export function attachBudyRelay({serviceWorker,indicator}){
 if(!serviceWorker?.addEventListener||typeof indicator?.offer!=='function')throw Error('budy_relay_configuration_required');
 const listener=e=>{
  if(!serviceWorker.controller||e.source!==serviceWorker.controller||e.data?.kind!==BUDY_RELAY)return;
  const event=projectBudyPush(e.data.event);
  if(!event)return;
  void Promise.resolve(indicator.offer({...event,silent:true,vibration:false})).catch(()=>{});
 };
 serviceWorker.addEventListener('message',listener);
 return ()=>serviceWorker.removeEventListener('message',listener);
}
