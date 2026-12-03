/* Read-only Smart Match timing. Same live batch; no I/O. */
const M=60000, norm=x=>String(x||"").replace(/^BKK_/,"");
const fresh=(stamp,now)=>Number.isFinite(stamp)&&stamp<=now+10000&&now-stamp<90000;
export function matchElasticPrediction(entry,doc,now){
 if(!entry||!["home","work"].includes(entry.dir)||!norm(entry.stopId)||!Number.isSafeInteger(entry.displayMs)||
  doc?.schemaVersion!==1||doc.source!=="BKK Zrt., CC BY 4.0"||!fresh(Date.parse(doc.generatedAt),now)||
  !Array.isArray(doc.rows)||doc.rows.length>1800)return null;
 const matches=rows=>rows.filter(p=>p?.routeKey==="bus:260"&&norm(p.stopId)===norm(entry.stopId)&&
  Number.isSafeInteger(p.scheduledMs)&&Math.abs(p.scheduledMs-entry.displayMs)<=30000&&
  Number.isSafeInteger(p.predictedMs)&&p.predictedMs>=now-180000&&p.predictedMs<=now+7200000&&
  Number.isInteger(p.delaySeconds)&&p.delaySeconds>=-1800&&p.delaySeconds<=7200&&
  Math.abs(p.predictedMs-p.scheduledMs-p.delaySeconds*1000)<=30000&&p.asOf===doc.generatedAt&&
  (p.delayPrecision===undefined||p.delayPrecision==="minute"));
 const exact=matches(doc.rows);
 const vehicle=Array.isArray(doc.vehicleRows)&&doc.vehicleRows.length<=400?
  matches(doc.vehicleRows).filter(p=>p.delayPrecision==="minute"):[];
 if(exact.length>1||vehicle.length>1)return null;
 return vehicle[0]||exact[0]||null;
}
export function elasticTiming(entry,cfg,doc,now,inputs,previous=null){
 const p=matchElasticPrediction(entry,doc,now);
 const key=entry.dir+"|"+norm(entry.stopId)+"|"+entry.displayMs;
 if(!p){
  // A missing batch must not rewind the retained bus to its original clock.
  // Never publish stale delay or an unverified origin recommendation as live.
  if(previous?.key===key&&previous.source!=="schedule"&&Number.isFinite(previous.targetMs))
   return {...previous,live:false,rag:"unknown",source:"last-known",leaveMs:null,tramLine:null,tramDepartMs:null};
  return {key,targetMs:entry.displayMs,leaveMs:entry.leaveMs,rag:"unknown",live:false,
   tramLine:entry.tramLine,tramDepartMs:entry.tramDepartMs,source:"schedule"};
 }
 const targetMs=p.predictedMs;
 const rag=p.delaySeconds<=0?(p.delaySeconds===0&&p.delayPrecision==="minute"?"amber":"green"):p.delaySeconds<=300?"amber":"red";
 const result={key,targetMs,leaveMs:null,rag,live:true,delaySeconds:p.delaySeconds,
  approximate:p.delayPrecision==="minute",source:"live",tramLine:null,tramDepartMs:null};
 const walk=(cfg.originWalkMin+cfg.originSafetyMin)*M;
 if(!Number.isFinite(walk)||walk<0)return result;
 if(entry.dir==="work"||cfg.type==="walk"){
  result.leaveMs=targetMs-walk;
  // Do not display a stale onward tram after the bus timing changes.
  if(p.delaySeconds===0){result.tramLine=entry.tramLine;result.tramDepartMs=entry.tramDepartMs;}
  return result;
 }
 // Recompute actual published feeder options to the exact boarding platform.
 // A bus delay is not a tram delay. No simple shift of the previous itinerary.
 const candidates=(inputs?.feeders||[]).filter(f=>norm(f.boardingId)===norm(entry.stopId)&&
  Number.isFinite(f.departMs)&&Number.isFinite(f.arriveMs)&&Number.isFinite(f.transferWalkMin))
  .map(f=>({...f,waitMin:(targetMs-f.arriveMs)/M-f.transferWalkMin,leaveMs:f.departMs-walk}))
  .filter(f=>f.waitMin>=cfg.transferSafetyMin&&f.waitMin<=cfg.maxWaitMin)
  .sort((a,b)=>Math.abs(a.waitMin-2)-Math.abs(b.waitMin-2)||a.transferMeters-b.transferMeters||b.leaveMs-a.leaveMs);
 const best=candidates[0];
 if(best){result.leaveMs=best.leaveMs;result.tramLine=best.line;result.tramDepartMs=best.departMs;}
 return result;
}
