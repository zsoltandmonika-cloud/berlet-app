// Read-only launcher projection. Never persist calendar records or provider tokens.
import {calendarAgendaWindow,calendarTodayKey} from './connect-one/calendar-overview.mjs?v=20261228-all-day-1';
const TZ='Europe/Budapest';
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const PROFILES=['m','z'],PROVIDERS=['gmail','outlook','m365'];
export const AGENDA='./connect-one/live.html?officeView=calendar';
const owns=(c,p)=>c?.profile===p&&PROVIDERS.includes(c.provider)&&UUID.test(c.connectionId??'');
const terminal=e=>['authentication_required','unauthorized_profile','session_changed','request_aborted'].includes(e?.message);
const abort=()=>{throw Error('request_aborted')};
export function eventAlive(event,now=Date.now()){
 if(event?.allDay===true)return event.endDate>calendarTodayKey(new Date(now));
 return Number.isFinite(Date.parse(event?.end))&&Date.parse(event.end)>now;
}
export function selectNextEvent(items,profile,now=Date.now()){
 if(!PROFILES.includes(profile))return null;
 const eligible=items.filter(({c,event})=>owns(c,profile)&&event?.profile===profile&&event.kind==='calendar'&&event.accountKey===JSON.stringify([profile,c.provider,c.connectionId])&&typeof event.id==='string'&&event.id.trim()&&event.id.length<=512&&!/[\x00-\x1f\x7f]/.test(event.id)&&Number.isFinite(Date.parse(event.start))&&eventAlive(event,now));
 return eligible.sort((a,b)=>Date.parse(a.event.start)-Date.parse(b.event.start)||a.event.id.localeCompare(b.event.id))[0]??null;
}
export async function collectNextEvent(api,profile,{signal,now=()=>Date.now()}={}){
 if(!PROFILES.includes(profile))throw Error('unauthorized_profile');
 const connections=await api.connections(profile,{signal});
 if(signal?.aborted)abort();
 if(!Array.isArray(connections)||connections.some(c=>!owns(c,profile)))throw Error('unauthorized_profile');
 const active=connections.filter(c=>c.status==='active');
 const window=calendarAgendaWindow(new Date(now()),31),items=[];
 let complete=active.length===connections.length;
 for(const c of active){
  if(signal?.aborted)abort();
  try{
   const result=await api.snapshot(profile,c,{kind:'calendar',window,maxPages:10,signal});
   if(signal?.aborted)abort();
   if(result.accountKey!==JSON.stringify([profile,c.provider,c.connectionId])||result.kind!=='calendar'||!Array.isArray(result.rows)||result.rows.some(event=>event.profile!==profile||event.accountKey!==result.accountKey))throw Error('unauthorized_profile');
   if(result.complete!==true)complete=false;
   for(const event of result.rows)items.push({c,event});
  }catch(e){if(signal?.aborted||terminal(e))throw e;complete=false}
 }
 if(signal?.aborted)abort();
 return {next:selectNextEvent(items,profile,now()),complete,active:active.length};
}
export function eventLabel(event,lang='hu'){
 const locale=lang==='en'?'en-CA':'hu-HU';
 const day=event.allDay===true?event.startDate:calendarTodayKey(new Date(event.start));
 const date=lang==='en'?day:day.replace(/-/g,'.')+'.';
 if(event.allDay===true)return date+' · '+(lang==='en'?'All day':'Egész nap');
 const time=new Intl.DateTimeFormat(locale,{timeZone:TZ,hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(new Date(event.start));
 return date+' · '+time;
}
export function eventHref(item,profile){
 if(!item||!owns(item.c,profile)||item.event.profile!==profile)return AGENDA;
 const payload={profile,provider:item.c.provider,connectionId:item.c.connectionId,itemId:item.event.id,kind:'calendar',at:item.event.start};
 const bytes=new TextEncoder().encode(JSON.stringify(payload));
 const encoded=btoa(String.fromCharCode(...bytes)).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
 return encoded.length<=2048?'./connect-one/live.html?widgetHome=calendar#sho-co-item-'+encoded:AGENDA;
}
