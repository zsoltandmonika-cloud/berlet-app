// Provider calendar reminders: absent/invalid = unknown, never "no reminders".
// The data is read-only and contains no account or event identifier.
const minute=v=>Number.isSafeInteger(v)&&v>=0&&v<=2147483647;
const methods=new Set(['popup','email','notification']);
export function projectCalendarReminders(value){
 if(!value||!['default','custom','provider'].includes(value.source)||!Array.isArray(value.items)||value.items.length>20)return null;
 const items=[];
 for(const x of value.items){
  if(!x||!methods.has(x.method)||!minute(x.minutes))return null;
  if(!items.some(y=>y.method===x.method&&y.minutes===x.minutes))items.push({method:x.method,minutes:x.minutes});
 }
 return {source:value.source,items:items.sort((a,b)=>a.minutes-b.minutes||a.method.localeCompare(b.method))};
}
export function readProviderReminders(provider,event,defaults){
 if(provider==='gmail'){
  const r=event?.reminders;
  if(typeof r?.useDefault!=='boolean')return null;
  const raw=r.useDefault?defaults:r.overrides??[];
  if(!Array.isArray(raw)||raw.some(x=>!x||!['popup','email'].includes(x.method)||!Number.isInteger(x.minutes)||x.minutes<0||x.minutes>40320))return null;
  return projectCalendarReminders({source:r.useDefault?'default':'custom',items:raw});
 }
 if(!['outlook','m365'].includes(provider)||typeof event?.isReminderOn!=='boolean')return null;
 if(!event.isReminderOn)return {source:'provider',items:[]};
 if(!minute(event.reminderMinutesBeforeStart))return null;
 return {source:'provider',items:[{method:'notification',minutes:event.reminderMinutesBeforeStart}]};
}
