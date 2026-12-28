// Pure calendar travel helpers. No GPS, routing requests, storage, or notification side effects.
export function validCoordinates(place){
 return Number.isFinite(place?.lat)&&Number.isFinite(place?.lng)&&Math.abs(place.lat)<=90&&Math.abs(place.lng)<=180;
}
export function straightLineKm(origin,destination){
 if(!validCoordinates(origin)||!validCoordinates(destination))return null;
 const rad=v=>v*Math.PI/180;
 const a=Math.sin(rad(destination.lat-origin.lat)/2)**2+Math.cos(rad(origin.lat))*Math.cos(rad(destination.lat))*Math.sin(rad(destination.lng-origin.lng)/2)**2;
 return 6371*2*Math.asin(Math.sqrt(Math.min(1,Math.max(0,a))));
}
export function verifiedDeviceFix(position,now=Date.now()){
 const c=position?.coords,p={lat:c?.latitude,lng:c?.longitude};
 return validCoordinates(p)&&Number.isFinite(c?.accuracy)&&c.accuracy>=0&&c.accuracy<=100&&Number.isFinite(position.timestamp)&&now-position.timestamp<=20000&&position.timestamp-now<=5000?p:null;
}
export function makeCalendarHandoff({destination,profile,eventStart,now=Date.now(),bufferMinutes=10}){
 if(!validCoordinates(destination)||typeof destination.name!=='string'||!destination.name.trim()||!['z','m'].includes(profile)||!Number.isFinite(now)||!Number.isInteger(bufferMinutes)||bufferMinutes<0||bufferMinutes>120)return null;
 const start=Date.parse(eventStart),arrival=start-bufferMinutes*60000;
 let mode='now',date='',time='';
 if(Number.isFinite(arrival)&&arrival>now&&arrival<=now+36*3600000){
  const parts=Object.fromEntries(new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/Budapest',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(new Date(arrival)).map(p=>[p.type,p.value]));
  mode='arrive';date=parts.year+'-'+parts.month+'-'+parts.day;time=parts.hour+':'+parts.minute;
 }
 const name=destination.name.trim().slice(0,120);
 return {source:'sho-connect-one-calendar-v1',profile,created:now,from:'',to:name,mode,date,time,...(mode==='arrive'?{arrivalTarget:arrival}:{}),verified:{destination:{name,lat:destination.lat,lng:destination.lng}}};
}

export const CALENDAR_ROUTE_RETURN_KEY='sho-connect-one-calendar-route-return-v1';
const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
export function calendarEventRef(value){
 if(!value||!['z','m'].includes(value.profile)||!['gmail','outlook','m365'].includes(value.provider)||!uuid.test(value.connectionId??'')||!uuid.test(value.ownerId??'')||!uuid.test(value.sessionId??'')||typeof value.itemId!=='string'||!value.itemId.trim()||value.itemId.length>512||/[\x00-\x1f\x7f]/.test(value.itemId)||typeof value.location!=='string'||!value.location.trim()||value.location.length>500||!Number.isFinite(Date.parse(value.at)))return null;
 return {profile:value.profile,provider:value.provider,connectionId:value.connectionId,ownerId:value.ownerId,sessionId:value.sessionId,itemId:value.itemId,at:new Date(value.at).toISOString(),location:value.location};
}
export function projectCalendarRouteReturn(value,now=Date.now()){
 const event=calendarEventRef(value?.event);
 if(!event||value.source!=='BKK_GTFS'||!Number.isFinite(now)||!Number.isFinite(value.created)||value.created>now+5000||now-value.created>10*60000||!Number.isFinite(value.generatedAt)||value.generatedAt>now+60000||now-value.generatedAt>30*3600000||!Number.isFinite(value.departure)||!Number.isFinite(value.arrival)||value.departure<=now||value.arrival<=value.departure||value.arrival-value.departure>5*3600000||value.arrival>Date.parse(event.at)-10*60000||typeof value.walkEstimated!=='boolean')return null;
 return {event,source:'BKK_GTFS',created:value.created,generatedAt:value.generatedAt,departure:value.departure,arrival:value.arrival,walkEstimated:value.walkEstimated};
}
export function routeMatchesEvent(route,event,now=Date.now()){
 const r=projectCalendarRouteReturn(route,now),e=calendarEventRef(event);
 return r&&e&&Object.keys(e).every(k=>e[k]===r.event[k])?r:null;
}
export function departureReminderMinutes(route,now=Date.now()){
 const r=projectCalendarRouteReturn(route,now);
 return r?Math.ceil((Date.parse(r.event.at)-r.departure)/60000):null;
}
export function departureReminderDraft(provider,current,minutes){
 if(!['gmail','outlook','m365'].includes(provider)||!current||!Array.isArray(current.items)||!Number.isInteger(minutes)||minutes<=0)return null;
 const google=provider==='gmail',method=google?'popup':'notification';
 if(minutes>(google?40320:2147483647))return null;
 if(current.items.some(x=>x.method===method&&x.minutes===minutes))return {status:'exists'};
 if(current.items.length>=(google?5:1))return {status:'full'};
 return {status:'ready',items:[...current.items.map(x=>({...x})),{method,minutes}],changesDefaults:google&&current.source==='default'};
}
