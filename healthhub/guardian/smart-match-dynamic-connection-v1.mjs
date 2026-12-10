/* Read-only onward departure selection. Never changes the boarded vehicle,
 * route, stops or GPS. Only exact published stop/time predictions are live. */
import {matchElasticPrediction} from "./smart-match-elastic-timing-v1.mjs?v=1";
const norm=x=>String(x||"").replace(/^BKK_/,"");
const tram=x=>["17","19","41"].includes(String(x));
export function isWorkboundBus(x){
 return x?.profile==="m"&&x.routeId==="monika-home-to-office"&&x.mode==="bus"&&x.line==="260";
}
export function onwardPrediction(line,stopId,scheduledMs,snapshot,now){
 const stamp=Date.parse(snapshot?.generatedAt);
 if(!norm(stopId)||!Number.isSafeInteger(scheduledMs)||snapshot?.schemaVersion!==1||
  snapshot.source!=="BKK Zrt., CC BY 4.0"||!Number.isFinite(stamp)||stamp>now+10000||now-stamp>=90000||
  !Array.isArray(snapshot.rows)||snapshot.rows.length>1800)return null;
 const matches=snapshot.rows.filter(p=>p?.routeKey===line&&norm(p.stopId)===norm(stopId)&&
  Number.isSafeInteger(p.scheduledMs)&&Math.abs(p.scheduledMs-scheduledMs)<=30000&&
  Number.isSafeInteger(p.predictedMs)&&p.predictedMs>=now-180000&&p.predictedMs<=now+7200000&&
  Number.isInteger(p.delaySeconds)&&p.delaySeconds>=-1800&&p.delaySeconds<=7200&&
  Math.abs(p.predictedMs-p.scheduledMs-p.delaySeconds*1000)<=30000&&p.asOf===snapshot.generatedAt&&
  (p.delayPrecision===undefined||p.delayPrecision==="minute"));
 return matches.length===1?matches[0]:null;
}
// Departure-board mode: show the next service at the established transfer stop,
 // regardless of the boarded vehicle's ETA or walking buffer. This is not a
 // claim that the passenger can catch it. Scan both loaded service days.
export function selectWorkboundOnward(lock,inputs,cfg,snapshot,now,dist){
 if(!isWorkboundBus(lock))return null;
 const candidates=[];
 for(const x of Array.from(inputs||[]).map(x=>x.onward).filter(Boolean)){
  for(const t of x.targets){
   if(!tram(t.line)||!(cfg.targetRoutes||[cfg.targetRoute]).includes(t.line))continue;
   const p=onwardPrediction("tram:"+t.line,t.boardingId,t.departMs,snapshot,now);
   const ms=p?.predictedMs??t.departMs;
   if(!Number.isSafeInteger(ms)||ms<now||ms>=lock.confirmedAt+14400000)continue;
   candidates.push({mode:"tram",line:t.line,ms,floor:t.floor||null,source:p?"live":"schedule",scheduledMs:t.departMs});
  }
 }
 return candidates.sort((a,b)=>a.ms-b.ms||Number(a.line==="41")-Number(b.line==="41")||a.scheduledMs-b.scheduledMs||a.line.localeCompare(b.line))[0]||null;
}
export function selectHomeboundOnward(entries,inputs,cfg,lock,snapshot,now){
 const candidates=[];
 for(const e of entries){
  if(e.dir!=="home"||!Number.isSafeInteger(e.displayMs))continue;
  const p=matchElasticPrediction(e,snapshot,now),ms=p?.predictedMs??e.displayMs;
  if(ms<now)continue;
  const observations=snapshot?.schemaVersion===1&&snapshot.source==="BKK Zrt., CC BY 4.0"&&Array.isArray(snapshot.vehicleProgress)&&snapshot.vehicleProgress.length<=400?
   snapshot.vehicleProgress.filter(v=>v?.routeKey==="bus:260"&&norm(v.stopId)===norm(e.stopId)&&
    Number.isSafeInteger(v.scheduledMs)&&Math.abs(v.scheduledMs-e.displayMs)<=30000&&
    typeof v.tripId==="string"&&v.tripId.length>0&&typeof v.vehicleId==="string"&&v.vehicleId.length>0&&
    ["approaching","passed"].includes(v.progress)&&Number.isSafeInteger(v.observedMs)&&v.observedMs<=now+10000&&now-v.observedMs<90000):[];
  if(observations.length===1&&observations[0].progress==="passed"&&(!p||observations[0].observedMs>=p.predictedMs))continue;
  candidates.push({entry:e,ms});
 }
 return candidates.sort((a,b)=>a.ms-b.ms||a.entry.displayMs-b.entry.displayMs)[0]?.entry||null;
}
