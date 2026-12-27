// Shared widget presentation contract, not an Android AppWidget implementation.
// Never persist actual message/event content in display settings.
import {accountsForProfile,listRecords} from './account-model.mjs';
export const WIDGET_TYPES=Object.freeze(['mail','month','agenda','combined']);
const bounded=(value,min,max,fallback)=>Number.isInteger(value)&&value>=min&&value<=max?value:fallback;
const validId=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,80}$/.test(v);
export function createWidgetConfig(profile,accounts,input){
 if(!['m','z'].includes(profile)||input?.profile!==profile||!validId(input.id)||!WIDGET_TYPES.includes(input.type))throw Error('invalid_widget');
 const owned=accountsForProfile(accounts,profile),allowed=new Set(owned.map(a=>a.key));
 const keys=input.accountKeys===null||input.accountKeys===undefined?null:[...new Set(Array.isArray(input.accountKeys)?input.accountKeys.filter(k=>allowed.has(k)):[])];
 const accountColors=Object.fromEntries(owned.flatMap(a=>{const v=input.accountColors?.[a.key];return typeof v==='string'&&/^#[0-9a-f]{6}$/i.test(v)?[[a.key,v.toUpperCase()]]:[]}));
 return Object.freeze({id:input.id,profile,type:input.type,accountKeys:keys===null?null:Object.freeze(keys),accountColors:Object.freeze(accountColors),
  opacity:bounded(input.opacity,0,100,75),font:bounded(input.font,85,130,100),
  maxRows:bounded(input.maxRows,2,12,5),days:bounded(input.days,1,31,7),
  showTitles:input.showTitles===true,showFrame:input.showFrame!==false,
  firstDay:input.firstDay==='sun'?'sun':'mon',unreadOnly:input.unreadOnly===true});
}
export function normalizeWidgetConfigs(profile,accounts,raw){
 if(!Array.isArray(raw))return [];
 const configs=new Map();
 for(const input of raw.slice(0,100))try{const cfg=createWidgetConfig(profile,accounts,input);configs.set(cfg.id,cfg)}catch{}
 return [...configs.values()];
}
const localDate=iso=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Budapest',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(iso));
const dateKey=d=>d.toISOString().slice(0,10);
function calendarDate(value){
 if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value))throw Error('invalid_widget_date');
 const d=new Date(value+'T00:00:00Z');if(!Number.isFinite(d.getTime())||dateKey(d)!==value)throw Error('invalid_widget_date');return d;
}
export function widgetPresentation({profile,accounts,records,config,date,authorized=false}){
 const cfg=createWidgetConfig(profile,accounts,config),d=calendarDate(date);
 // This flag is a model input, not authorization. The native/runtime layer MUST
 // establish live owner/profile access before invoking and clear cached views on revocation.
 if(authorized!==true)return {id:cfg.id,type:cfg.type,locked:true,mail:[],agenda:[],days:[],unread:0};
 const owned=accountsForProfile(accounts,profile),byKey=new Map(owned.map(a=>[a.key,a]));
 const mail=listRecords(records,owned,profile,'mail',cfg.accountKeys);
 const calendar=listRecords(records,owned,profile,'calendar',cfg.accountKeys);
 const end=new Date(d);end.setUTCDate(end.getUTCDate()+cfg.days);
 const colorFor=key=>cfg.accountColors[key]??byKey.get(key).color;
 const projected=(r,kind)=>({id:r.id,accountKey:r.accountKey,color:colorFor(r.accountKey),
  label:byKey.get(r.accountKey).label,...(cfg.showTitles?{title:r.title}:{}),
  ...(kind==='mail'?{unread:r.unread,at:r.at}:{start:r.start,end:r.end})});
 const showMail=['mail','combined'].includes(cfg.type),showAgenda=['agenda','combined'].includes(cfg.type);
 const agenda=showAgenda?calendar.filter(r=>localDate(r.start)>=date&&localDate(r.start)<dateKey(end)).slice(0,cfg.maxRows).map(r=>projected(r,'calendar')):[];
 const days=[];
 if(cfg.type==='month'){
  const first=new Date(d);first.setUTCDate(1);
  const shift=(first.getUTCDay()+(cfg.firstDay==='mon'?6:0))%7;
  for(let i=0;i<42;i++){
   const cell=new Date(first);cell.setUTCDate(1-shift+i);const key=dateKey(cell);
   const events=calendar.filter(r=>localDate(r.start)===key);
   days.push({date:key,day:cell.getUTCDate(),outside:cell.getUTCMonth()!==first.getUTCMonth(),count:events.length,colors:events.slice(0,5).map(r=>colorFor(r.accountKey))});
  }
 }
 return {id:cfg.id,type:cfg.type,locked:false,unread:showMail?mail.filter(r=>r.unread).length:0,
  mail:showMail?mail.filter(r=>!cfg.unreadOnly||r.unread).slice(0,cfg.maxRows).map(r=>projected(r,'mail')):[],
  agenda,days};
}
