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
 if(Number.isFinite(arrival)&&arrival>now){
  const parts=Object.fromEntries(new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/Budapest',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(new Date(arrival)).map(p=>[p.type,p.value]));
  mode='arrive';date=parts.year+'-'+parts.month+'-'+parts.day;time=parts.hour+':'+parts.minute;
 }
 const name=destination.name.trim().slice(0,120);
 return {source:'sho-connect-one-calendar-v1',profile,created:now,from:'',to:name,mode,date,time,verified:{destination:{name,lat:destination.lat,lng:destination.lng}}};
}
