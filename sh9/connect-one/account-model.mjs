import {allDayDateFields} from './calendar-all-day.mjs';
import {projectCalendarReminders} from './calendar-reminders.mjs?v=20261228-1';
// Connect One Phase 1: pure account and list-metadata model. No credentials, storage, network or authorization claims.
const PROFILES=["z","m"], PROVIDERS=["gmail","outlook","m365"];
export const COLORS=Object.freeze(["#EA4335","#0078D4","#7B61A8","#34A853","#64748B"]);
function requireProfile(profile){if(!PROFILES.includes(profile))throw new Error("invalid_profile");return profile}

function requireId(value){if(typeof value!=="string"||!value.trim()||value.length>512)throw new Error("invalid_id");return value}

function cleanText(value,max=512){if(typeof value!=="string"||value.length>max)throw new Error("invalid_text");return value}

function accountKey(profile,provider,id){requireProfile(profile);if(!PROVIDERS.includes(provider))throw new Error("invalid_provider");return JSON.stringify([profile,provider,requireId(id)])}

function createAccount(input){const {profile,provider,id,label,color=COLORS[0],notifications=true,calendarVisible=true}=input;const key=accountKey(profile,provider,id);if(!/^#[0-9a-f]{6}$/i.test(color)||typeof notifications!=="boolean"||typeof calendarVisible!=="boolean")throw new Error("invalid_preferences");return Object.freeze({key,profile,provider,id,label:cleanText(label,100),color,notifications,calendarVisible})}

function accountsForProfile(accounts,profile){requireProfile(profile);return accounts.filter(a=>a.profile===profile&&a.key===accountKey(a.profile,a.provider,a.id))}

function upsertAccount(accounts,profile,input){requireProfile(profile);if(input.profile!==profile)throw new Error("profile_mismatch");const account=createAccount(input);return [...accounts.filter(a=>a.key!==account.key),account]}

function normalizeTime(value){if(typeof value!=="string"||!/^\d{4}-\d{2}-\d{2}T/.test(value))throw new Error("invalid_time");const n=Date.parse(value);if(!Number.isFinite(n)||!/(Z|[+-]\d{2}:\d{2})$/i.test(value))throw new Error("invalid_time");return new Date(n).toISOString()}

function normalizeRecord(account,kind,input){
 const key=accountKey(account.profile,account.provider,account.id);
 if(account.key!==key)throw new Error("invalid_account");
 if(!["mail","calendar"].includes(kind))throw new Error("invalid_kind");
 const id=requireId(input.id);
 const base={key:JSON.stringify([key,kind,id]),accountKey:key,profile:account.profile,kind,id,title:cleanText(input.title??"",512)};
 if(kind==="mail"){
  if(typeof input.unread!=="boolean")throw new Error("invalid_unread");
  const flags={};
  if(typeof input.starred==="boolean")flags.starred=input.starred;
  if(typeof input.important==="boolean")flags.important=input.important;
  if(typeof input.sender==="string")flags.sender=input.sender.replace(/[\x00-\x1f\x7f]/g," ").slice(0,160);
  // Optional structured sender domain; never infer from the display name.
  if(typeof input.senderDomain==="string"&&input.senderDomain.length<=253){
   const domain=input.senderDomain.toLowerCase(),labels=domain.split(".");
   if(labels.length>=2&&labels.every(x=>/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(x))&&/[a-z]/.test(labels.at(-1)))flags.senderDomain=domain;
  }
  if(input.senderBrandHint==="adopraxis"&&flags.senderDomain==="menedzserpraxis.hu")flags.senderBrandHint="adopraxis";
  if(typeof input.preview==="string")flags.preview=input.preview.replace(/[\x00-\x1f\x7f]/g," ").slice(0,240);
  if(typeof input.hasAttachments==="boolean")flags.hasAttachments=input.hasAttachments;
  return Object.freeze({...base,at:normalizeTime(input.at),unread:input.unread,...flags});
 }
 const start=normalizeTime(input.start),end=normalizeTime(input.end);
 if(end<=start)throw new Error("invalid_interval");
 const rawLocation=typeof input.location==="string"?input.location:
  typeof input.location?.displayName==="string"?input.location.displayName:"";
 const location=rawLocation.trim()?cleanText(rawLocation.trim(),500):"";
 const reminders=projectCalendarReminders(input.reminders);
 return Object.freeze({...base,start,end,...allDayDateFields(input),...(location?{location}:{}),...(reminders?{reminders}:{})});
}

function applyDelta(records,profile,account,kind,{upserts=[],removed=[]}){requireProfile(profile);if(account.profile!==profile||account.key!==accountKey(account.profile,account.provider,account.id))throw new Error("profile_mismatch");if(!["mail","calendar"].includes(kind))throw new Error("invalid_kind");const keys=new Set(removed.map(id=>JSON.stringify([account.key,kind,requireId(id)])));const incoming=upserts.map(r=>normalizeRecord(account,kind,r));if(incoming.some(r=>keys.has(r.key)))throw new Error("ambiguous_delta");const map=new Map(records.map(r=>[r.key,r]));for(const key of keys)map.delete(key);for(const row of incoming)map.set(row.key,row);return [...map.values()]}

function listRecords(records,accounts,profile,kind,selectedKeys=null){if(!["mail","calendar"].includes(kind))throw new Error("invalid_kind");const allowed=new Set(accountsForProfile(accounts,profile).filter(a=>kind!=="calendar"||a.calendarVisible).filter(a=>selectedKeys===null||selectedKeys.includes(a.key)).map(a=>a.key));return records.filter(r=>r.profile===profile&&r.kind===kind&&allowed.has(r.accountKey)).sort((a,b)=>{const cmp=kind==="mail"?b.at.localeCompare(a.at):a.start.localeCompare(b.start);return cmp||a.key.localeCompare(b.key)})}

export { accountKey, createAccount, accountsForProfile, upsertAccount, normalizeRecord, applyDelta, listRecords };
