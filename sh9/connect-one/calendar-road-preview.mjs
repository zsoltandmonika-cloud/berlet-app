// Reuse the deployed authenticated SHO road routing service. No background requests.
import {validCoordinates,verifiedDeviceFix} from './calendar-travel.mjs?v=20261228-2';
export const ROAD_ROUTE_ENDPOINT='https://vhsrupphzcjkdrusonzh.supabase.co/functions/v1/hh-sho-taxi-routes-v1';
const inRegion=p=>validCoordinates(p)&&p.lat>=46&&p.lat<=49&&p.lng>=17&&p.lng<=21;
export function roadRequest(origin,destination){
 if(!inRegion(origin)||!inRegion(destination)||Math.abs(origin.lat-destination.lat)<0.00001&&Math.abs(origin.lng-destination.lng)<0.00001)return null;
 return {action:'estimate',from:{location:{lat:origin.lat,lng:origin.lng}},to:{location:{lat:destination.lat,lng:destination.lng}}};
}
export function projectRoadEstimate(raw,receivedAt=Date.now()){
 if(!raw||!Number.isFinite(receivedAt)||!Number.isFinite(raw.distanceKm)||raw.distanceKm<=0||raw.distanceKm>250||!Number.isInteger(raw.travelMinutes)||raw.travelMinutes<=0||raw.travelMinutes>1440)return null;
 const trafficAware=raw.source==='Google Routes'&&raw.trafficAware===true;
 if(!trafficAware&&!(raw.source==='OpenStreetMap / OSRM'&&raw.trafficAware===false))return null;
 return {source:raw.source,trafficAware,distanceKm:raw.distanceKm,travelMinutes:raw.travelMinutes,receivedAt};
}
export function roadDepartureScenario(estimate,eventStart,now=Date.now()){
 const e=projectRoadEstimate(estimate,estimate?.receivedAt);
 if(!e||!Number.isFinite(now)||e.receivedAt>now+5000||now-e.receivedAt>5*60000||!Number.isFinite(Date.parse(eventStart)))return null;
 const departure=Date.parse(eventStart)-(e.travelMinutes+10)*60000;
 return {departure,late:departure<=now,trafficAware:e.trafficAware};
}
export async function fetchRoadEstimate({origin,destination,getSession,profile,publishableKey,fetcher=globalThis.fetch,signal,now=Date.now}){
 const body=roadRequest(origin,destination);if(!body||!['m','z'].includes(profile)||typeof publishableKey!=='string'||!publishableKey||publishableKey.startsWith('sb_secret_'))throw Error('invalid_route');
 const first=await getSession(profile);
 if(!first?.accessToken||!first.ownerId||!first.sessionId||signal?.aborted)throw Error('route_session_unavailable');
 const r=await fetcher(ROAD_ROUTE_ENDPOINT,{method:'POST',headers:{Authorization:'Bearer '+first.accessToken,apikey:publishableKey,'Content-Type':'application/json'},body:JSON.stringify(body),credentials:'omit',cache:'no-store',redirect:'error',signal});
 if(!r.ok)throw Error('road_route_unavailable');
 const raw=await r.json(),last=await getSession(profile);
 if(signal?.aborted||last?.ownerId!==first.ownerId||last?.sessionId!==first.sessionId)throw Error('route_session_unavailable');
 const estimate=projectRoadEstimate(raw,now());if(!estimate)throw Error('invalid_road_response');return estimate;
}
export function createRoadPreview({destination,eventStart,en=false,isActive=()=>true,request}){
 const tr=(hu,english)=>en?english:hu,make=(tag,label='',klass='')=>{const el=document.createElement(tag);el.textContent=label;if(klass)el.className=klass;return el};
 const panel=make('section','','co-reminder-form');
 const title=make('h3',tr('Autós útvonal · aktuális becslés','Driving route · current estimate'));
 const note=make('p',tr('A gomb friss GPS-helyzetet kér, és az indulási pontot, valamint a kiválasztott célt elküldi a meglévő SHO útvonalszolgáltatásnak. A Google útvonalkérés költséggel járhat.','The button requests fresh GPS and sends the origin and selected destination to the existing SHO routing service. Google routing may incur charges.'),'co-caption');
 const btn=make('button',tr('Autós menetidő lekérése','Get driving time'),'co-calendar-map');btn.type='button';
 const status=make('div','','co-caption');status.setAttribute('role','status');
 panel.append(title,note,btn,status);
 let previous=null,controller=null,observer=null,timer=null;
 const active=()=>panel.isConnected&&isActive();
 const dispose=()=>{controller?.abort();clearTimeout(timer);observer?.disconnect();observer=null;previous=null;};
 const fmt=ts=>new Intl.DateTimeFormat(en?'en-GB':'hu-HU',{timeZone:'Europe/Budapest',month:'short',day:'numeric',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(new Date(ts));
 btn.onclick=()=>{
  if(!active()||btn.disabled)return;
  if(!navigator.geolocation){status.textContent=tr('GPS nem érhető el.','GPS unavailable.');return}
  clearTimeout(timer);btn.disabled=true;status.textContent=tr('Friss GPS-helyzet lekérése…','Getting fresh GPS…');
  if(!observer){observer=new MutationObserver(()=>{if(!active())dispose()});observer.observe(document.body,{childList:true,subtree:true})}
  const failed=()=>{if(active()){status.textContent=tr('A menetidő nem érhető el. Ellenőrizd a GPS-t és a kapcsolatot.','Travel time unavailable. Check GPS and connection.');btn.disabled=false}};
  navigator.geolocation.getCurrentPosition(async pos=>{
   if(!active())return;
   const origin=verifiedDeviceFix(pos);if(!origin){failed();return}
   controller=new AbortController();const timeout=setTimeout(()=>controller?.abort(),30000);
   try{
    const e=await request(origin,destination,controller.signal);if(!active())return;
    const plan=roadDepartureScenario(e,eventStart);status.replaceChildren();
    status.append(make('p',e.travelMinutes+tr(' perc · ',' min · ')+new Intl.NumberFormat(en?'en-GB':'hu-HU',{maximumFractionDigits:1}).format(e.distanceKm)+' km','co-calendar-place-name'));
    status.append(make('p',e.trafficAware?tr('Google Routes · forgalomfüggő becslés a lekéréskor.','Google Routes · traffic-aware estimate at request time.'):tr('OSRM · közúti becslés, élő forgalom nélkül.','OSRM · road estimate without live traffic.')));
    if(plan)status.append(make('p',plan.late?tr('A mostani menetidő és a 10 perc ráhagyás alapján már indulni kellene.','Based on current travel time and 10 min buffer, departure is already due.'):tr('Indulás, ha ez a menetidő marad: ','Departure if this travel time holds: ')+fmt(plan.departure)));
    if(previous&&previous.source===e.source){const change=e.travelMinutes-previous.travelMinutes;if(change)status.append(make('p',tr('Változás az előző lekérés óta: ','Change since previous request: ')+(change>0?'+':'')+change+tr(' perc (a kiindulási pont is változhatott).',' min (origin may also have changed).')))}
    status.append(make('p',tr('Nem jövőbeli forgalmi előrejelzés és nem automatikus riasztás. Új lekérés szükséges, ha változnak a körülmények.','Not a future traffic forecast or automatic alert. Refresh if conditions change.')));
    previous=e;btn.textContent=tr('Menetidő frissítése','Refresh travel time');
    timer=setTimeout(()=>{if(active())status.textContent=tr('A becslés lejárt. Kérj friss menetidőt.','Estimate expired. Refresh travel time.')},5*60000);
   }catch{failed()}finally{clearTimeout(timeout);controller=null;if(active())btn.disabled=false}
  },failed,{enableHighAccuracy:true,maximumAge:0,timeout:12000});
 };
 return panel;
}
