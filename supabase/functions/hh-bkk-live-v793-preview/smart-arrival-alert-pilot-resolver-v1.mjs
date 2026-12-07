// Read-only v859/v806 pilot resolver. Exact daytime 260 trips only; never used as arrival evidence.
export function createPilotResolver(network,timetable,catalog,now){
 const SOURCE="BKK Zrt., CC BY 4.0",key="bus:260",rawId="2600";
 const fresh=(doc,max)=>{const t=Date.parse(doc?.generatedAt);return doc?.schemaVersion===1&&doc?.source===SOURCE&&Number.isFinite(t)&&t<=now+10000&&now-t<=max};
 if(!fresh(network,36*3600000)||!fresh(timetable,36*3600000)||!fresh(catalog,36*3600000)||
 network.feedType!=="BKK GTFS static route/stop patterns; NOT time-aware / real-time"||
 timetable.feedType!=="BKK GTFS schedule - planned departures, NOT realtime"||
 timetable.timezone!=="Europe/Budapest"||!Array.isArray(network.routes)||!Array.isArray(timetable.trips)||!Array.isArray(timetable.days)||!Array.isArray(catalog.routes))return null;
 const mapping=catalog.routes.filter(r=>r?.gtfsRouteIds?.includes(rawId));
 if(mapping.length!==1||mapping[0].id!=="260"||mapping[0].mode!=="bus")return null;
 const patterns=network.routes.filter(r=>r?.id==="260"&&r.mode==="bus"&&["0","1"].includes(r.direction)&&Array.isArray(r.stops))
 .map(r=>({directionId:Number(r.direction),headsign:r.headsign,stops:r.stops.map(s=>s[0])}));
 const norm=s=>typeof s==="string"?s.replace(/^BKK_/,""):"";
 // Distinct GTFS stop patterns are not distinct directions. Verify each
 // pattern independently; exclude incomplete/ambiguous patterns.
 const byStops=new Map(),directions=new Set();
 for(const p of patterns){
  const stops=p.stops.map(norm),anchor=p.directionId===1?"F00630":"F00631",other=p.directionId===1?"F00631":"F00630";
  if(stops.some(s=>!s)||stops.filter(s=>s===anchor).length!==1||stops.filter(s=>s==="056124").length!==1||stops.includes(other))continue;
  if(p.directionId===1?stops.indexOf(anchor)>=stops.indexOf("056124"):stops.indexOf("056124")>=stops.indexOf(anchor))continue;
  const signature=JSON.stringify(stops),dirs=byStops.get(signature)||new Set();dirs.add(p.directionId);byStops.set(signature,dirs);directions.add(p.directionId);
 }
 if(directions.size!==2)return null;
 const tz=new Intl.DateTimeFormat("en-CA",{timeZone:"Europe/Budapest",year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",hourCycle:"h23"});
 const index=new Map();
 for(const trip of timetable.trips){
  if(!Array.isArray(trip)||trip.length!==3||trip[0]!=="260"||typeof trip[1]!=="string"||!Array.isArray(trip[2])||trip[2].length<2)continue;
  const rows=trip[2];if(rows.some((s,i)=>!Array.isArray(s)||!norm(s[0])||!Number.isSafeInteger(s[1])||!Number.isSafeInteger(s[2])||s[1]>s[2]||(i>0&&s[1]<rows[i-1][2])))continue;
  // Resolve only exact known stop patterns with unique directional anchors.
  const stops=rows.map(s=>norm(s[0]));
  const unique=s=>stops.filter(x=>x===s).length===1;
  const toward=unique("F00630")&&unique("056124")&&!stops.includes("F00631")&&stops.indexOf("F00630")<stops.indexOf("056124");
  const reverse=unique("F00631")&&unique("056124")&&!stops.includes("F00630")&&stops.indexOf("056124")<stops.indexOf("F00631");
  const matched=byStops.get(JSON.stringify(stops));
  if(matched?.size!==1)continue;
  const directionId=[...matched][0];
  if(directionId===1?!toward:!reverse)continue;
  // This pilot is restricted to same-service-day regular 260 trips. Existing v859 strips
  // service date and raw stop_sequence; no midnight/frequency/variant inference.
  const part=t=>Object.fromEntries(tz.formatToParts(t).map(x=>[x.type,x.value]));
  const first=part(rows[0][1]*60000),last=part(rows[rows.length-1][2]*60000);
  const date=first.year+first.month+first.day;
  if(date!==last.year+last.month+last.day||Number(first.hour)<5||Number(last.hour)>23||!timetable.days.includes(first.year+"-"+first.month+"-"+first.day))continue;
  const row={directionId,stops:rows.map(s=>norm(s[0])),firstMs:rows[0][1]*60000,lastMs:rows[rows.length-1][2]*60000};
  const id=JSON.stringify([trip[1],date]);const entries=index.get(id)||[];entries.push(row);index.set(id,entries);
 }
 return function resolve(q){
  if(!q||q.rawRouteId!==rawId||typeof q.tripId!=="string"||!(/^\d{8}$/).test(q.startDate||"")||
   !(q.directionId===null||[0,1].includes(q.directionId))||!norm(q.rawStopId)||!Number.isSafeInteger(q.stopSequence)||!Number.isSafeInteger(q.observedMs))return null;
  const id=JSON.stringify([q.tripId,q.startDate]),rows=index.get(id);
  if(rows?.length!==1)return null;
  // An omitted RT direction is resolved only by a unique dated static trip and explicit RT stop membership.
  const r=rows[0],stop=norm(q.rawStopId);
  if((q.directionId!==null&&r.directionId!==q.directionId)||r.stops.filter(s=>s===stop).length!==1||
   q.observedMs<r.firstMs-10*60000||q.observedMs>r.lastMs+2*3600000)return null;
  // v859 has no raw sequence number, so trust ONLY the explicit RT stop ID
  // after membership/direction validation; do not map seq to array offset.
  const next=r.stops[r.stops.indexOf(stop)+1];
  return {routeKey:key,directionId:r.directionId,stopId:stop,tripInstanceId:id,nextStopId:next&&r.stops.filter(s=>s===next).length===1?next:null};
 };
}
