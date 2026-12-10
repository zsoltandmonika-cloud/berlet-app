/* Read-only onward departure selection. Never changes the boarded vehicle,
 * route, stops or GPS. Only exact published stop/time predictions are live. */
import {matchElasticPrediction} from "./smart-match-elastic-timing-v1.mjs?v=1";
const MIN=60000, norm=x=>String(x||"").replace(/^BKK_/,"");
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
function walkMs(cfg,stops,from,to,dist){
 if(!stops?.[from]||!stops?.[to])return null;
 const meters=dist(stops[from],stops[to]);
 if(!Number.isFinite(meters)||meters>cfg.maxTransferMeters)return null;
 return (Math.max(cfg.transferWalkMin,Math.ceil(meters*1.4/65))+cfg.transferSafetyMin)*MIN;
}
export function selectWorkboundOnward(lock,inputs,cfg,snapshot,now,dist){
 if(!isWorkboundBus(lock))return null;
 const scheduled=lock.busScheduledMs,stop=lock.busStopId;
 if(!Number.isSafeInteger(scheduled)||!norm(stop))return null;
 const data=Array.from(inputs||[]).map(x=>x.onward).filter(Boolean);
 const matches=data.flatMap(x=>x.feeders.filter(f=>f.line==="260"&&f.departMs===scheduled&&norm(f.startId)===norm(stop)).map(f=>({x,f})));
 const keys=new Set(matches.map(({f})=>f.endId+"|"+f.arriveMs));
 if(keys.size!==1)return null;
 const {x,f}=matches[0];
 const origin=matchElasticPrediction({dir:"work",stopId:stop,displayMs:scheduled},snapshot,now);
 // Preserve the actual pinned bus estimate if its origin prediction has aged out.
 const delay=origin?origin.delaySeconds*1000:Math.max(-1800000,Math.min(7200000,lock.departMs-scheduled));
 const atTransfer=onwardPrediction("bus:260",f.endId,f.arriveMs,snapshot,now);
 const arrival=atTransfer?.predictedMs??(f.arriveMs+delay);
 const candidates=[];
 for(const t of x.targets){
  if(!tram(t.line)||!(cfg.targetRoutes||[cfg.targetRoute]).includes(t.line))continue;
  const walk=walkMs(cfg,x.stops,f.endId,t.boardingId,dist);
  if(walk===null)continue;
  const p=onwardPrediction("tram:"+t.line,t.boardingId,t.departMs,snapshot,now);
  const ms=p?.predictedMs??t.departMs;
  if(!Number.isSafeInteger(ms)||ms<Math.max(now,arrival)+walk||ms-lock.confirmedAt>=14400000)continue;
  candidates.push({mode:"tram",line:t.line,ms,floor:t.floor||null,source:p?"live":"schedule",scheduledMs:t.departMs});
 }
 // Earliest feasible actual departure; 41 remains eligible, but loses a tie.
 return candidates.sort((a,b)=>a.ms-b.ms||Number(a.line==="41")-Number(b.line==="41")||a.scheduledMs-b.scheduledMs||a.line.localeCompare(b.line))[0]||null;
}
export function selectHomeboundOnward(entries,inputs,cfg,lock,snapshot,now){
 const current=lock?.routeId==="monika-260"&&lock.mode==="tram"?lock:null;
 const feeders=Array.from(inputs||[]).flatMap(x=>x.feeders||[]);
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
  if(current){
   const actual=feeders.filter(x=>x.line===current.line&&x.departMs===current.departMs);
   const f=actual.filter(x=>norm(x.boardingId)===norm(e.stopId));
   if(actual.length&&!f.length)continue;
   if(f.length){
    const earliest=Math.max(...f.map(x=>{
     const live=onwardPrediction("tram:"+x.line,x.startId,x.departMs,snapshot,now);
     return Math.max(now,x.arriveMs+(live?.delaySeconds??0)*1000)+(x.transferWalkMin+cfg.transferSafetyMin)*MIN;
    }));
    if(ms<earliest)continue;
   }
  }
  candidates.push({entry:e,ms});
 }
 return candidates.sort((a,b)=>a.ms-b.ms||a.entry.displayMs-b.entry.displayMs)[0]?.entry||null;
}
