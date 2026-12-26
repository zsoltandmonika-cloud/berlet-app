// Pure account-specific notification preference and delivery policy.
// Does not send or schedule notifications, and does not override Android channel settings.
const validTime=v=>typeof v==='string'&&/^([01]\d|2[0-3]):[0-5]\d$/.test(v);
export function notificationPreference(input={}){
 return Object.freeze({enabled:input.enabled===true,sound:input.sound==='silent'?'silent':'system',vibration:input.vibration===true,
  quiet:input.quiet===true,start:validTime(input.start)?input.start:'22:00',end:validTime(input.end)?input.end:'07:00',
  showContent:input.showContent===true});
}
export function notificationDecision({preference,instant,authorized=false,permission=false}){
 const p=notificationPreference(preference);
 if(!authorized||!permission||!p.enabled)return {deliver:false,reason:'disabled_or_unauthorized'};
 const d=new Date(instant);if(!Number.isFinite(d.getTime()))throw Error('invalid_notification_time');
 const hhmm=new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/Budapest',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(d);
 const quiet=p.quiet&&(p.start===p.end|| (p.start<p.end?hhmm>=p.start&&hhmm<p.end:hhmm>=p.start||hhmm<p.end));
 return quiet?{deliver:false,reason:'quiet_hours'}:{deliver:true,sound:p.sound,vibration:p.vibration,showContent:p.showContent};
}
