// Shared in-memory, bounded read-only polling. Call get() only after owner authentication.
// No timers, disk writes, inference or retries inside a poll.
import {readLocalPlanUsage} from './codex-plan-usage.mjs';
const unavailable=()=>({source:'codex-app-server',status:'unavailable',reason:'USAGE_UNAVAILABLE'});
export function createUsageCache({expectedEmail,read=readLocalPlanUsage,now=Date.now,intervalMs=30000}={}){
 let snapshot=null,pending=null,next=0;
 const enabled=typeof expectedEmail==='string'&&!!expectedEmail.trim();
 const delay=Math.max(30000,Number.isFinite(intervalMs)?intervalMs:30000);
 function get(){
  if(!enabled)return unavailable();
  const t=now();
  if(!pending&&t>=next){
   next=t+delay;
   pending=Promise.resolve().then(()=>read({expectedEmail})).then(x=>{
    // The local probe produces a sanitized projection; never return arbitrary fields.
    if(x?.source!=='codex-app-server'||x.status!=='observed'||x.plan!=='plus'||!Number.isSafeInteger(x.observedAt)||x.observedAt>now()||now()-x.observedAt>60000){snapshot=null;return}
    const windows={fiveHour:null,weekly:null};
    for(const [k,d] of [['fiveHour',300],['weekly',10080]]){
     const w=x.windows?.[k];
     if(w?.kind!==k||w.windowDurationMins!==d||!Number.isFinite(w.usedPercent)||w.usedPercent<0||w.usedPercent>100)continue;
     windows[k]={kind:k,windowDurationMins:d,usedPercent:w.usedPercent,remainingPercent:100-w.usedPercent,resetAtMs:Number.isSafeInteger(w.resetAtMs)?w.resetAtMs:null};
    }
    const c=x.credits;
    const credits=typeof c?.hasCredits==='boolean'&&typeof c?.unlimited==='boolean'?{hasCredits:c.hasCredits,unlimited:c.unlimited,balance:typeof c.balance==='string'&&/^\d{1,20}(?:\.\d{1,8})?$/.test(c.balance)?c.balance:null}:null;
    snapshot={source:'codex-app-server',status:'observed',plan:'plus',observedAt:x.observedAt,windows,credits};
   }).catch(()=>{snapshot=null}).finally(()=>{next=Math.max(next,now()+delay);pending=null});
  }
  if(!snapshot||t<snapshot.observedAt||t-snapshot.observedAt>60000)return unavailable();
  return JSON.parse(JSON.stringify(snapshot));
 }
 return {get};
}
