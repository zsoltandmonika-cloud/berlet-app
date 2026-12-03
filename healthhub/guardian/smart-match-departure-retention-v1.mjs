/* Conservative boarding-selection bridge, pending verified passage adapter.
 * Reuses existing sanitized prediction rows. This is NOT a vehicle passage
 * detector: a predicted departure and a timeout are never proof of passage.
 * No I/O, timers, storage writes or network.
 */
const GRACE=90_000, MAX_DELAY=7_200_000;
const norm=x=>typeof x==="string"?x.replace(/^BKK_/,""):"";
const bus=e=>e&&["home","work"].includes(e.dir)&&!!norm(e.stopId)&&Number.isSafeInteger(e.displayMs);
const key=e=>bus(e)?e.dir+"|"+norm(e.stopId)+"|"+e.displayMs:null;
function estimate(entry,snapshot,now){
 if(!bus(entry)||snapshot?.schemaVersion!==1||snapshot.source!=="BKK Zrt., CC BY 4.0")return null;
 const stamp=Date.parse(snapshot.generatedAt);
 if(!Number.isFinite(stamp)||stamp>now+10_000||now-stamp>=GRACE)return null;
 const matches=rows=>Array.isArray(rows)?rows.filter(p=>p?.routeKey==="bus:260"&&
  norm(p.stopId)===norm(entry.stopId)&&Number.isSafeInteger(p.scheduledMs)&&
  Math.abs(p.scheduledMs-entry.displayMs)<=30_000&&Number.isSafeInteger(p.predictedMs)&&
  Number.isInteger(p.delaySeconds)&&p.delaySeconds>=-1800&&p.delaySeconds<=7200&&
  Math.abs(p.predictedMs-p.scheduledMs-p.delaySeconds*1000)<=30_000&&
  p.asOf===snapshot.generatedAt&&p.predictedMs<=entry.displayMs+MAX_DELAY+30_000&&
  p.predictedMs>=now-GRACE):[];
 if(!Array.isArray(snapshot.rows)||snapshot.rows.length>1800)return null;
 const exact=matches(snapshot.rows);
 if(exact.length>1)return null;
 const fallback=Array.isArray(snapshot.vehicleRows)&&snapshot.vehicleRows.length<=400?
  matches(snapshot.vehicleRows).filter(p=>p.delayPrecision==="minute"):[];
 const p=exact[0]||(fallback.length===1?fallback[0]:null);
 return p?{predictedMs:p.predictedMs,stamp}:null;
}
export function selectSmartMatchDeparture(entries,now,scope,previous,snapshot){
 const next=entries.find(x=>x.displayMs>=now)||null;
 const prior=previous?.scope===scope?entries.find(e=>key(e)&&key(e)===previous.key):null;
 if(prior&&prior.displayMs<now){
  const fresh=estimate(prior,snapshot,now);
  const old=previous.estimate;
  // Smart Delay Follow: retain the last verified predicted departure as a
  // selection deadline even if its live signal expires. It is not a fresh
  // delay value and must never be shown as live by the delay pill.
  // Never extend the deadline by rendering or replaying the same batch.
  const previousEstimate=old&&Number.isSafeInteger(old.predictedMs)&&Number.isFinite(old.stamp)&&
   old.stamp<=now+10_000&&old.predictedMs<=prior.displayMs+MAX_DELAY+30_000?old:null;
  const live=fresh&&(!previousEstimate||fresh.stamp>=previousEstimate.stamp)?fresh:null;
  const retained=live||previousEstimate;
  const deadline=Math.min(prior.displayMs+MAX_DELAY+GRACE,
   Math.max(prior.displayMs+GRACE,retained?retained.predictedMs+GRACE:0));
  if(now<deadline)return {entry:prior,memory:{scope,key:key(prior),estimate:retained},
   status:live?"estimated-hold":"unconfirmed-hold"};
 }
 // After reloading, recover a past scheduled row only with a fresh, unique
 // still-future prediction. Never guess which past vehicle is still coming.
 const past=entries.filter(e=>bus(e)&&e.displayMs<now&&now-e.displayMs<=MAX_DELAY);
 const eligible=past.map(entry=>({entry,estimate:estimate(entry,snapshot,now)}))
  .filter(x=>x.estimate&&x.estimate.predictedMs>now);
 const recovered=eligible.length===1?eligible[0]:null;
 const entry=recovered&&(!next||recovered.entry.displayMs<next.displayMs)?recovered.entry:next;
 const live=entry?(entry===recovered?.entry?recovered.estimate:estimate(entry,snapshot,now)):null;
 return {entry,memory:key(entry)?{scope,key:key(entry),estimate:live}:null,
  status:entry===recovered?.entry?"estimated-hold":"scheduled"};
}
