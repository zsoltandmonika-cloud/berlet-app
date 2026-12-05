// Candidate only. Not imported by the production 260 scheduler.
// Static data proves identity, NEVER that a vehicle is arriving.
// Raw GTFS stop_sequence, route_id, trip_id and service calendar are mandatory.
// One bounded index per exact mode:line; no dependence on public short-name uniqueness.
import {normalizeArrivalBatch} from './smart-arrival-alert-gtfs-v1.mjs';
export const SCHEMA='sho.arrival.gtfs-index/1';
const SOURCE='BKK Zrt., CC BY 4.0';
const ZONE='Europe/Budapest';
const MAX_AGE=36*3600000,MAX_TRIPS=30000,MAX_ROWS=400000,MAX_TOTAL_ROWS=800000;
const own=(o,k)=>o!=null&&Object.prototype.hasOwnProperty.call(o,k);
const safeId=x=>typeof x==='string'&&x.length>0&&x.length<=100&&!/[\x00-\x1f\x7f]/.test(x);
const stopId=x=>safeId(x)?x.replace(/^BKK_/,''):'';
const dir=x=>x===0||x==='0'?0:x===1||x==='1'?1:null;
const integer=x=>typeof x==='number'&&Number.isSafeInteger(x)?x:typeof x==='string'&&/^\d{1,9}$/.test(x)?Number(x):NaN;
const routeKey=x=>typeof x==='string'&&/^[a-z]+:[^:\x00-\x1f]{1,60}$/.test(x);
function validDate(x){
 if(typeof x!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(x))return false;
 const t=Date.parse(x+'T00:00:00Z');return Number.isFinite(t)&&new Date(t).toISOString().slice(0,10)===x;
}
function dateOf(x){
 if(typeof x!=='string'||!/^\d{8}$/.test(x))return null;
 const iso=x.slice(0,4)+'-'+x.slice(4,6)+'-'+x.slice(6,8);return validDate(iso)?iso:null;
}
function gtfsSecs(x){
 if(typeof x!=='string'||!/^\d{1,2}:[0-5]\d:[0-5]\d$/.test(x))return NaN;
 const [h,m,s]=x.split(':').map(Number);return h<=47?h*3600+m*60+s:NaN;
}
const fmt=new Intl.DateTimeFormat('en-GB',{timeZone:ZONE,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
// GTFS service time = local noon minus 12 elapsed hours, including DST days.
function serviceEpoch(date){
 if(!validDate(date))return NaN;
 const noon=Date.parse(date+'T12:00:00Z');
 const matches=[60,120].map(m=>noon-m*60000).filter(t=>{const p=Object.fromEntries(fmt.formatToParts(t).map(x=>[x.type,x.value]));return p.year+'-'+p.month+'-'+p.day===date&&p.hour==='12'&&p.minute==='00'});
 return matches.length===1?matches[0]-43200000:NaN;
}
function catalogMap(catalog,now){
 const stamp=Date.parse(catalog?.generatedAt);
 if(catalog?.schemaVersion!==1||catalog.source!==SOURCE||catalog.feedType!=='GTFS static route catalog (NOT real-time)'||!Number.isFinite(stamp)||stamp>now+10000||now-stamp>MAX_AGE||!Array.isArray(catalog.routes)||catalog.routes.length>1500)return null;
 const byKey=new Map(),byRaw=new Map();
 for(const r of catalog.routes){
  const key=r?.mode+':'+r?.id;
  if(!routeKey(key)||byKey.has(key)||!Array.isArray(r.gtfsRouteIds)||r.gtfsRouteIds.length<1||r.gtfsRouteIds.length>20)return null;
  const ids=new Set();
  for(const raw of r.gtfsRouteIds){if(!safeId(raw)||byRaw.has(raw))return null;ids.add(raw);byRaw.set(raw,key)}
  byKey.set(key,ids);
 }
 return {byKey,byRaw};
}
const fail=reason=>{throw Error('arrival index: '+reason)};
function serviceEntry(start,end,days,exceptions){
 if(!Array.isArray(days)||days.length!==7||days.some(x=>x!==0&&x!==1)||!Array.isArray(exceptions)||exceptions.length>800)return null;
 if(start===null&&end===null){if(days.some(Boolean))return null}
 else if(!validDate(start)||!validDate(end)||start>end)return null;
 const ex=new Map();
 for(const e of exceptions){if(!Array.isArray(e)||e.length!==2||!validDate(e[0])||typeof e[1]!=='boolean'||ex.has(e[0]))return null;ex.set(e[0],e[1])}
 return {start,end,days,ex};
}
function runsOn(s,date){
 if(s.ex.has(date))return s.ex.get(date);
 if(!s.start||date<s.start||date>s.end)return false;
 return s.days[(new Date(date+'T12:00:00Z').getUTCDay()+6)%7]===1;
}
// CSV rows are supplied by a trusted bounded ZIP/CSV reader, not the browser.
// The existing GTFS downloader can reuse this contract without another live feed.
export function buildArrivalIndex({catalog,key,generatedAt,routes,trips,stopTimes,calendar=[],calendarDates=[],frequencies=[]}){
 const now=Date.parse(generatedAt),cm=catalogMap(catalog,now),ids=cm?.byKey.get(key);
 if(!Number.isFinite(now)||!ids)fail('unmapped route');
 const rawRoutes=new Set();
 for(const r of routes){if(!ids.has(r.route_id))continue;if(rawRoutes.has(r.route_id)||(r.route_short_name||'').trim()!==key.slice(key.indexOf(':')+1))fail('raw route mismatch');rawRoutes.add(r.route_id)}
 if(rawRoutes.size!==ids.size)fail('incomplete raw routes');
 const excluded=new Set();
 for(const r of frequencies)if(safeId(r.trip_id))excluded.add(r.trip_id);
 const selected=new Map(),seen=new Set();let skipped=0,rows=0;
 for(const r of trips){
  if(!ids.has(r.route_id))continue;
  if(!safeId(r.trip_id)||seen.has(r.trip_id))fail('duplicate or invalid trip id');
  seen.add(r.trip_id);if(seen.size>MAX_TRIPS)fail('trip capacity');
  const direction=dir(r.direction_id);
  if(direction===null||excluded.has(r.trip_id)||!safeId(r.service_id)){skipped++;continue}
  selected.set(r.trip_id,{tripId:r.trip_id,rawRouteId:r.route_id,directionId:direction,serviceId:r.service_id,events:[]});
 }
 for(const r of stopTimes){
  const t=selected.get(r.trip_id);if(!t)continue;
  if(++rows>MAX_ROWS||t.events.length>=250)fail('stop capacity');
  const seq=integer(r.stop_sequence),a=gtfsSecs(r.arrival_time),d=gtfsSecs(r.departure_time),stop=stopId(r.stop_id);
  if(!Number.isSafeInteger(seq)||seq<0||!stop||!Number.isFinite(a)||!Number.isFinite(d)||a>d)fail('invalid stop row');
  t.events.push([seq,stop,a,d]);
 }
 const used=new Set(),out=[];
 for(const t of selected.values()){
  const e=t.events.sort((a,b)=>a[0]-b[0]);if(e.length<2){skipped++;continue}
  if(e.some((r,i)=>i>0&&(r[0]===e[i-1][0]||r[2]<e[i-1][3])))fail('conflicting stop sequence/time');
  used.add(t.serviceId);out.push([t.tripId,t.rawRouteId,t.directionId,t.serviceId,e[0][3],e[e.length-1][2],e.map(r=>[r[0],r[1]])]);
 }
 if(!out.length)fail('no supported trips');
 const svc=new Map();
 const days=['monday','tuesday','wednesday','thursday','friday','saturday','sunday'];
 for(const r of calendar){
  if(!used.has(r.service_id))continue;
  if(svc.has(r.service_id))fail('duplicate calendar');
  const start=dateOf(r.start_date),end=dateOf(r.end_date),flags=days.map(k=>integer(r[k]));
  if(!start||!end||!serviceEntry(start,end,flags,[]))fail('invalid calendar');
  svc.set(r.service_id,[start,end,flags,new Map()]);
 }
 for(const r of calendarDates){
  if(!used.has(r.service_id))continue;
  const date=dateOf(r.date),kind=integer(r.exception_type);
  if(!date||![1,2].includes(kind))fail('invalid exception');
  if(!svc.has(r.service_id))svc.set(r.service_id,[null,null,[0,0,0,0,0,0,0],new Map()]);
  const ex=svc.get(r.service_id)[3];if(ex.has(date)||ex.size>=800)fail('duplicate or oversized exception');
  ex.set(date,kind===1);
 }
 if([...used].some(s=>!svc.has(s)))fail('missing calendar');
 return {schema:SCHEMA,source:SOURCE,timezone:ZONE,generatedAt,key,rawRouteIds:[...ids],services:[...svc].map(([id,[a,b,d,e]])=>[id,a,b,d,[...e]]),trips:out,coverage:{trips:out.length,skipped,rows}};
}
export function createUniversalArrivalResolver({catalog,indexes,now}){
 const cm=catalogMap(catalog,now);
 if(!cm||!Array.isArray(indexes)||!indexes.length||indexes.length>10)return null;
 const trips=new Map(),seenKeys=new Set();let total=0;
 for(const doc of indexes){
  const stamp=Date.parse(doc?.generatedAt),ids=cm.byKey.get(doc?.key);
  if(doc?.schema!==SCHEMA||doc.source!==SOURCE||doc.timezone!==ZONE||!ids||seenKeys.has(doc.key)||!Number.isFinite(stamp)||stamp>now+10000||now-stamp>MAX_AGE||
   !Array.isArray(doc.rawRouteIds)||doc.rawRouteIds.length!==ids.size||new Set(doc.rawRouteIds).size!==ids.size||doc.rawRouteIds.some(x=>!ids.has(x))||
   !Array.isArray(doc.services)||doc.services.length>MAX_TRIPS||!Array.isArray(doc.trips)||!doc.trips.length||doc.trips.length>MAX_TRIPS)return null;
  seenKeys.add(doc.key);const services=new Map();
  for(const s of doc.services){
   if(!Array.isArray(s)||s.length!==5||!safeId(s[0])||services.has(s[0]))return null;
   const v=serviceEntry(...s.slice(1));if(!v)return null;services.set(s[0],v);
  }
  let rows=0;
  for(const t of doc.trips){
   if(!Array.isArray(t)||t.length!==7)return null;
   const [id,raw,direction,service,first,last,stops]=t;
   if(!safeId(id)||trips.has(id)||!ids.has(raw)||![0,1].includes(direction)||!services.has(service)||
    !Number.isSafeInteger(first)||!Number.isSafeInteger(last)||first<0||last<first||last>=172800||
    !Array.isArray(stops)||stops.length<2||stops.length>250)return null;
   const bySeq=new Map();let prev=-1;
   for(const pair of stops){
    if(!Array.isArray(pair)||pair.length!==2||!Number.isSafeInteger(pair[0])||pair[0]<0||pair[0]<=prev||!safeId(pair[1])||stopId(pair[1])!==pair[1])return null;
    prev=pair[0];bySeq.set(pair[0],pair[1]);if(++rows>MAX_ROWS||++total>MAX_TOTAL_ROWS)return null;
   }
   trips.set(id,{key:doc.key,raw,direction,service:services.get(service),first,last,bySeq});
  }
 }
 return q=>{
  if(!q||!safeId(q.tripId)||!safeId(q.rawRouteId)||!(q.directionId===null||[0,1].includes(q.directionId))||!Number.isSafeInteger(q.stopSequence)||!Number.isSafeInteger(q.observedMs))return null;
  const t=trips.get(q.tripId),date=dateOf(q.startDate);
  if(!t||!date||!runsOn(t.service,date)||t.raw!==q.rawRouteId||(q.directionId!==null&&q.directionId!==t.direction))return null;
  if(q.startTime!==null&&q.startTime!==undefined&&gtfsSecs(q.startTime)!==t.first)return null;
  const stop=stopId(q.rawStopId),epoch=serviceEpoch(date);
  if(!stop||t.bySeq.get(q.stopSequence)!==stop||!Number.isFinite(epoch)||q.observedMs<epoch+t.first*1000-600000||q.observedMs>epoch+t.last*1000+7200000)return null;
  return {routeKey:t.key,directionId:t.direction,stopId:stop,tripInstanceId:JSON.stringify([q.tripId,q.startDate])};
 };
}
// Full RT feed required: detect conflicting raw records before narrowing by route.
// Non-scheduled, deleted and unresolved records cannot create an arrival candidate.
export function normalizeUniversalArrivalBatch(feed,resolve,now){
 if(!Array.isArray(feed?.entity)||feed.entity.length>5000)return null;
 const vehicles=new Map(),trips=new Map();
 const identity=e=>{const v=e?.vehicle,t=v?.trip;return {v,t,vid:safeId(v?.vehicle?.id)?v.vehicle.id:null,tid:safeId(t?.tripId)&&dateOf(t.startDate)?JSON.stringify([t.tripId,t.startDate]):null}};
 for(const e of feed.entity){const {vid,tid}=identity(e);if(vid)vehicles.set(vid,(vehicles.get(vid)||0)+1);if(tid)trips.set(tid,(trips.get(tid)||0)+1)}
 const entity=feed.entity.filter(e=>{
  const {v,t,vid,tid}=identity(e);
  return !!v&&!!t&&e.isDeleted!==true&&!!vid&&!!tid&&vehicles.get(vid)===1&&trips.get(tid)===1&&(!own(t,'scheduleRelationship')||t.scheduleRelationship===0);
 });
 return normalizeArrivalBatch({...feed,entity},resolve,now);
}
