import {validSenderDomain,validSenderBrandHint} from './mail-sender-domain.mjs';
import {allDayDateFields} from './calendar-all-day.mjs';
import {projectCalendarReminders} from './calendar-reminders.mjs';
// Connect One Phase 1: pure account and list-metadata model. No credentials, storage, network or authorization claims.
const PROFILES=["z","m"], PROVIDERS=["gmail","outlook","m365"];
export const COLORS=Object.freeze(["#C49A89","#83B9E8","#90C6A4","#BDA5DF","#E8C77F"]);
function requireProfile(profile){if(!PROFILES.includes(profile))throw new Error("invalid_profile");return profile}

function requireId(value){if(typeof value!=="string"||!value.trim()||value.length>512)throw new Error("invalid_id");return value}

function cleanText(value,max=512){if(typeof value!=="string"||value.length>max)throw new Error("invalid_text");return value}

function accountKey(profile,provider,id){requireProfile(profile);if(!PROVIDERS.includes(provider))throw new Error("invalid_provider");return JSON.stringify([profile,provider,requireId(id)])}

function createAccount(input){const {profile,provider,id,label,color=COLORS[0],notifications=true,calendarVisible=true}=input;const key=accountKey(profile,provider,id);if(!/^#[0-9a-f]{6}$/i.test(color)||typeof notifications!=="boolean"||typeof calendarVisible!=="boolean")throw new Error("invalid_preferences");return Object.freeze({key,profile,provider,id,label:cleanText(label,100),color,notifications,calendarVisible})}

function accountsForProfile(accounts,profile){requireProfile(profile);return accounts.filter(a=>a.profile===profile&&a.key===accountKey(a.profile,a.provider,a.id))}

function upsertAccount(accounts,profile,input){requireProfile(profile);if(input.profile!==profile)throw new Error("profile_mismatch");const account=createAccount(input);return [...accounts.filter(a=>a.key!==account.key),account]}

function normalizeTime(value){if(typeof value!=="string"||!/^\d{4}-\d{2}-\d{2}T/.test(value))throw new Error("invalid_time");const n=Date.parse(value);if(!Number.isFinite(n)||!/(Z|[+-]\d{2}:\d{2})$/i.test(value))throw new Error("invalid_time");return new Date(n).toISOString()}

function widgetMetadata(input,kind){const out={};for(const [k,max] of kind==='mail'?[['sender',160],['preview',240]]:[['location',240]])if(typeof input[k]==='string')out[k]=input[k].replace(/[\x00-\x1f\x7f]/g,' ').slice(0,max);if(kind==='mail'){const domain=validSenderDomain(input.senderDomain);if(domain)out.senderDomain=domain;const hint=validSenderBrandHint(input.senderBrandHint,domain);if(hint)out.senderBrandHint=hint}if(kind==='mail')for(const k of ['starred','important','hasAttachments'])if(typeof input[k]==='boolean')out[k]=input[k];return out}

function normalizeRecord(account,kind,input){const key=accountKey(account.profile,account.provider,account.id);if(account.key!==key)throw new Error("invalid_account");if(!["mail","calendar"].includes(kind))throw new Error("invalid_kind");const id=requireId(input.id);const base={key:JSON.stringify([key,kind,id]),accountKey:key,profile:account.profile,kind,id,title:cleanText(input.title??"",512)};if(kind==="mail"){if(typeof input.unread!=="boolean")throw new Error("invalid_unread");return Object.freeze({...base,at:normalizeTime(input.at),unread:input.unread,...widgetMetadata(input,kind)})}const start=normalizeTime(input.start),end=normalizeTime(input.end);if(end<=start)throw new Error("invalid_interval");const reminders=projectCalendarReminders(input.reminders);return Object.freeze({...base,start,end,...allDayDateFields(input),...widgetMetadata(input,kind),...(reminders?{reminders}:{})})}

function applyDelta(records,profile,account,kind,{upserts=[],removed=[]}){requireProfile(profile);if(account.profile!==profile||account.key!==accountKey(account.profile,account.provider,account.id))throw new Error("profile_mismatch");if(!["mail","calendar"].includes(kind))throw new Error("invalid_kind");const keys=new Set(removed.map(id=>JSON.stringify([account.key,kind,requireId(id)])));const incoming=upserts.map(r=>normalizeRecord(account,kind,r));if(incoming.some(r=>keys.has(r.key)))throw new Error("ambiguous_delta");const map=new Map(records.map(r=>[r.key,r]));for(const key of keys)map.delete(key);for(const row of incoming)map.set(row.key,row);return [...map.values()]}

function listRecords(records,accounts,profile,kind,selectedKeys=null){if(!["mail","calendar"].includes(kind))throw new Error("invalid_kind");const allowed=new Set(accountsForProfile(accounts,profile).filter(a=>kind!=="calendar"||a.calendarVisible).filter(a=>selectedKeys===null||selectedKeys.includes(a.key)).map(a=>a.key));return records.filter(r=>r.profile===profile&&r.kind===kind&&allowed.has(r.accountKey)).sort((a,b)=>{const cmp=kind==="mail"?b.at.localeCompare(a.at):a.start.localeCompare(b.start);return cmp||a.key.localeCompare(b.key)})}

export { accountKey, createAccount, accountsForProfile, upsertAccount, normalizeRecord, applyDelta, listRecords };
