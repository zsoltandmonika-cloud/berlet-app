/* Smart Hub v859: official GTFS static stop-time matcher.
 * No manufactured trips or live ETAs; walking estimates are explicitly approximate.
 * The stop-pattern graph and selected GTFS trips must share exact stop IDs.
 */
(function(root,factory){
 const api=factory();
 if(typeof module==='object'&&module.exports)module.exports=api;
 if(root)root.HH_BKK_TIMETABLE_V859=Object.freeze(api);
})(typeof window!=='undefined'?window:null,function(){
 'use strict';
 const SOURCE='BKK Zrt., CC BY 4.0';
 function validate(doc,now=Date.now()){
  if(!doc||doc.source!==SOURCE||doc.schemaVersion!==1||
   doc.feedType!=='BKK GTFS schedule - planned departures, NOT realtime'||
   !Array.isArray(doc.trips)||!Array.isArray(doc.days)||doc.days.length>5||
   doc.trips.length<50||doc.trips.length>250000)return null;
  const stamp=Date.parse(doc.generatedAt||'');
  if(!Number.isFinite(stamp)||stamp>now+60000||now-stamp>36*3600000)return null;
  const out=[];
  for(const row of doc.trips){
   if(!Array.isArray(row)||row.length!==3||typeof row[0]!=='string'||
    typeof row[1]!=='string'||!row[1]||!Array.isArray(row[2])||
    row[2].length<2||row[2].length>300)continue;
   if(!['260','17','19','1','41','218','923','934'].includes(row[0]))continue;
   let prev=-Infinity,stops=[];
   for(const stop of row[2]){
    if(!Array.isArray(stop)||stop.length!==3||typeof stop[0]!=='string'||
     !Number.isInteger(stop[1])||!Number.isInteger(stop[2])||
     stop[1]>stop[2]||stop[1]<prev){stops=[];break}
    prev=stop[2];stops.push(stop);
   }
   if(stops.length>1)out.push({line:row[0],tripId:row[1],stops});
  }
  return out.length>=30?{
   generatedAt:doc.generatedAt,trips:out,
   _index:new Map()
  }:null;
 }
 function walkingMinutes(meters){
  return Number.isFinite(meters)&&meters>=0
   ?Math.ceil(meters/70):null;
 }
 function legMatches(schedule,leg){
  if(!schedule||!leg||!leg.line)return [];
  const routeId=String(leg.line.gtfsRouteId||leg.line.id),shortName=String(leg.line.id),
   mode=String(leg.line.mode||''),boardId=String(leg.enter?.id||''),
   alightId=String(leg.exit?.id||'');
  if(!boardId||!alightId||boardId===alightId)return [];
  const lineStops=Array.isArray(leg.line.stops)?leg.line.stops:[];
  let expected=null;
  if(lineStops.length){
   const from=lineStops.findIndex(stop=>String(stop?.id||'')===boardId);
   const to=lineStops.findIndex((stop,index)=>index>from&&String(stop?.id||'')===alightId);
   if(from<0||to<=from)return [];
   expected=lineStops.slice(from,to+1).map(stop=>String(stop.id));
  }
  // Different branches of the same GTFS route can share board/alight stops.
  // Include the complete expected stop segment in the cache key.
  const key=[routeId,shortName,mode,boardId,alightId,expected?JSON.stringify(expected):'*'].join(':');
  if(schedule._index?.has(key))return schedule._index.get(key);
  const matched=[];
  for(const trip of schedule.trips){
   const tripRouteId=String(trip.routeId||'');
   const routeMatch=tripRouteId?tripRouteId===routeId:
    !leg.line.gtfsRouteId&&String(trip.line||'')===shortName&&
     (!mode||!trip.mode||String(trip.mode)===mode);
   if(!routeMatch)continue;
   let board=null,boardIndex=-1;
   for(let i=0;i<trip.stops.length;i++){
    const stop=trip.stops[i];
    if(boardIndex<0&&stop[0]===boardId){
     const pickupType=stop.length>=5?stop[3]:0;
     if(pickupType!==0)continue;
     board=stop;boardIndex=i;continue;
    }
    if(boardIndex>=0&&stop[0]===alightId){
     const dropoffType=stop.length>=5?stop[4]:0;
     if(dropoffType!==0||stop[1]<=board[2])continue;
     if(expected){
      const actual=[];
      for(let j=boardIndex;j<=i;j++){
       const id=String(trip.stops[j]?.[0]||'');
       if(id&&(!actual.length||actual[actual.length-1]!==id))actual.push(id);
      }
      if(actual.length!==expected.length||actual.some((id,index)=>id!==expected[index]))continue;
     }
     matched.push({routeId,lineId:shortName,mode,tripId:trip.tripId,boardId,alightId,
      board:board[2],alight:stop[1]});
     break;
    }
   }
  }
  matched.sort((a,b)=>a.board-b.board);
  if(schedule._index)schedule._index.set(key,matched);
  return matched;
 }
 function distance(a,b){
  if(!a||!b||![a.lat,a.lng,b.lat,b.lng].every(Number.isFinite))return Infinity;
  const k=Math.PI/180;
  return Math.round(6371000*Math.hypot((a.lat-b.lat)*k,(a.lng-b.lng)*k*
   Math.cos(((a.lat+b.lat)/2)*k)));
 }
 function findTimings(schedule,itinerary,request={mode:'now'},limit=3,now=Date.now()){
  if(!schedule||!itinerary||!Array.isArray(itinerary.legs)||!itinerary.legs.length||
   itinerary.legs.length>5||!Number.isFinite(now))return [];
  const mode=request?.mode||'now';
  if(!['now','depart','arrive'].includes(mode))return [];
  const at=mode==='now'?now:Number(request?.at);
  if(!Number.isFinite(at)||at<now-60000||at>now+36*3600000)return [];
  const approach=walkingMinutes(itinerary.approach);
  const finish=walkingMinutes(itinerary.finish);
  if(approach===null||finish===null)return [];
  const transferWalks=[],transferMinimums=[];
  for(let i=1;i<itinerary.legs.length;i++){
   const a=itinerary.legs[i-1],b=itinerary.legs[i],walk=walkingMinutes(distance(a.exit,b.enter));
   if(walk===null)return [];
   // Keep estimated walking separate from interchange buffer. Even identical
   // platform coordinates need a minimum 3-minute connection allowance.
   transferWalks.push(walk);
   transferMinimums.push(Math.max(3,walk+2));
  }
  const choices=itinerary.legs.map(leg=>legMatches(schedule,leg));
  if(choices.some(a=>!a.length))return [];
  const nowMin=Math.ceil(now/60000),atMin=mode==='arrive'?Math.floor(at/60000):Math.ceil(at/60000);
  // Time-bound calculations are only possible for matching published GTFS trips.
  // Arrive-by searches backward up to 4 hours for a feasible connection.
  const minOrigin=mode==='arrive'?Math.max(nowMin,atMin-240):Math.max(nowMin,atMin);
  const maxOrigin=mode==='arrive'?atMin:atMin+90;
  const out=[];
  const first=choices[0].filter(a=>{
   const origin=a.board-approach-1;
   return origin>=minOrigin&&origin<=maxOrigin;
  });
  // Arrive-by explores the latest candidate departures first. The bounded
  // depth-first search backtracks across later legs instead of trusting the
  // first connecting bus/tram when that choice makes a subsequent transfer fail.
  const candidates=mode==='arrive'?first.slice(-600).reverse():first.slice(0,600);
  let explored=0,stopSearch=false;
  const MAX_STATES=12000,MAX_OUTPUT=500;
  function emit(initial,legs,waiting){
   const previous=legs[legs.length-1];
   const originMin=initial.board-approach-1,arrivalMin=previous.alight+finish;
   if(originMin<nowMin||arrivalMin<=originMin||
      (mode==='arrive'&&arrivalMin>atMin))return;
   out.push({departure:new Date(originMin*60000).toISOString(),
    arrival:new Date(arrivalMin*60000).toISOString(),
    firstBoard:new Date(initial.board*60000).toISOString(),
    departureStop:itinerary.legs[0].enter.name,
    waitMinutes:waiting,
    walkMinutes:approach+finish+transferWalks.reduce((a,b)=>a+b,0),
    walkVerified:false,verified:true,source:'BKK_GTFS',
    generatedAt:schedule.generatedAt,
    matchedLegs:legs.map(t=>({lineId:t.lineId||t.routeId,routeId:t.routeId,
     mode:t.mode||'',boardStopId:t.boardId,alightStopId:t.alightId,tripId:t.tripId})),
    // Expose the exact provider-matched GTFS leg clocks; never infer a trip.
    legTimes:legs.map(t=>({
     departure:new Date(t.board*60000).toISOString(),
     arrival:new Date(t.alight*60000).toISOString()
    }))
   });
   if(out.length>=MAX_OUTPUT)stopSearch=true;
  }
  function connect(initial,index,previous,legs,waiting){
   if(stopSearch||++explored>MAX_STATES){stopSearch=true;return}
   if(index>=choices.length){emit(initial,legs,waiting);return}
   const minimum=transferMinimums[index-1];
   const earliest=previous.alight+minimum+1,latest=previous.alight+minimum+90;
   for(const next of choices[index]){
    if(next.board<earliest)continue;
    if(next.board>latest)break;
    legs.push(next);
    connect(initial,index+1,next,legs,waiting+next.board-previous.alight-minimum);
    legs.pop();
    if(stopSearch)return;
   }
  }
  for(const initial of candidates){
   connect(initial,1,initial,[initial],0);
   if(stopSearch)break;
  }
  out.sort((a,b)=>mode==='arrive'
   ?Date.parse(b.departure)-Date.parse(a.departure)||Date.parse(a.arrival)-Date.parse(b.arrival)
   :Date.parse(a.departure)-Date.parse(b.departure)||Date.parse(a.arrival)-Date.parse(b.arrival));
  const keep=Number.isInteger(limit)?Math.max(1,Math.min(50,limit)):3;
  return out.slice(0,keep);
 }
 function findTiming(schedule,itinerary,now=Date.now()){
  const matches=findTimings(schedule,itinerary,{mode:'now'},50,now);
  return matches.sort((a,b)=>Date.parse(a.arrival)-Date.parse(b.arrival)||
   Date.parse(a.departure)-Date.parse(b.departure))[0]||null;
 }
 /* v967: only the NEXT strictly later, verified journey for this exact
    line sequence, boarding stops and directions. Never query from 'now'
    when a valid itinerary is already displayed. Sparse 260 service may
    require more than one 90-minute window, so scan up to 12 hours. */
 function nextTiming(schedule,itinerary,afterDeparture,now=Date.now()){
  if(!schedule||!itinerary||!Number.isFinite(now))return null;
  const after=Number.isFinite(afterDeparture)?afterDeparture:now-60000;
  let cursor=Math.max(now,after+60000);
  const limit=Math.min(now+36*3600000,cursor+12*3600000);
  for(;cursor<=limit;cursor+=90*60000){
   const matches=findTimings(schedule,itinerary,{mode:'depart',at:cursor},5,now);
   const next=matches.find(t=>Date.parse(t.departure)>after&&
    Date.parse(t.departure)>=now-60000);
   if(next)return next;
  }
  return null;
 }
 return {validate,walkingMinutes,legMatches,findTiming,findTimings,nextTiming,version:'967'};
});
