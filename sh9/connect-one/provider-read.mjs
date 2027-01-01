import {senderDomainFields} from './mail-sender-domain.mjs';
import {calendarCollectionBase} from './calendar-collection-id.mjs';
import {providerAllDayDates} from './calendar-all-day.mjs';
import {readProviderReminders} from './calendar-reminders.mjs';
import {gmailListFilter} from './gmail-folders.mjs';
import {isGraphInboxPage,graphInboxLinkShape} from './graph-inbox-route.mjs';
// Connect One read-only primary inbox/calendar snapshot adapter. Injected transport MUST be authenticated and account-bound; no token handling, no delta/write support, no live use until authorization and UAT.
const GMAIL="https://gmail.googleapis.com/gmail/v1/users/me/messages", GCAL="https://www.googleapis.com/calendar/v3/calendars/primary/events", GRAPH_MAIL="https://graph.microsoft.com/v1.0/me/mailFolders/inbox/messages", GRAPH_CAL="https://graph.microsoft.com/v1.0/me/calendarView";
function query(base,params){return base+"?"+Object.entries(params).filter(([,v])=>v!==undefined&&v!==null).map(([k,v])=>encodeURIComponent(k)+"="+encodeURIComponent(String(v))).join("&")}

function instant(v){if(typeof v!=="string"||!/(Z|[+-]\d{2}:\d{2})$/i.test(v)||!Number.isFinite(Date.parse(v)))throw Error("invalid_timestamp");return new Date(v).toISOString()}

function list(v){if(!Array.isArray(v))throw Error("invalid_provider_response");return v}

function id(v){if(typeof v!=="string"||!v.trim()||v.length>512||v==="."||v==="..")throw Error("invalid_provider_id");return v}

function title(v){return typeof v==="string"?v.slice(0,512):""}

function utcGraph(v){if(!v||v.timeZone!=="UTC"||typeof v.dateTime!=="string")throw Error("unexpected_graph_timezone");return instant(v.dateTime.endsWith("Z")?v.dateTime:v.dateTime+"Z")}

function graphNext(v,base){if(v===undefined||v===null)return null;if(base===GRAPH_MAIL){if(!isGraphInboxPage(v))throw Error("unsafe_graph_nextlink");return v}if(typeof v!=="string"||!v.startsWith(base+"?")||v.includes("#")||/[\u0000-\u0020\\]/.test(v)||v.length>16000)throw Error("unsafe_graph_nextlink");return v}

function googleNext(v){if(v===undefined||v===null)return null;if(typeof v!=="string"||!v||v.length>16000)throw Error("invalid_page_token");return v}

// Widget brands use only a single unambiguous Gmail From mailbox; never a display name.
function widgetGmailBrandFields(headers){
 const from=headers.filter(h=>String(h.name).toLowerCase()==='from');
 if(from.length!==1||typeof from[0].value!=='string')return {};
 const value=from[0].value;
 if(value.length>512||/[\x00-\x1f\x7f]/.test(value))return {};
 const trimmed=value.trim();
 if(!trimmed.includes('<'))return senderDomainFields(trimmed);
 const match=/^(?:"(?:[^"\\]|\\.)*"|[^<>,;@"\r\n]*)\s*<([^<>]+)>$/.exec(trimmed);
 return match?senderDomainFields(match[1].trim()):{};
}
function normalizeMail(provider,r,metadata=false,mailListMetadata=false,widgetBrandMetadata=false){if(provider==="gmail"){if(typeof r.internalDate!=="string"||!/^\d+$/.test(r.internalDate))throw Error("invalid_internal_date");return {id:id(r.id),title:title(list(r.payload?.headers??[]).find(h=>String(h.name).toLowerCase()==="subject")?.value),at:new Date(Number(r.internalDate)).toISOString(),unread:list(r.labelIds??[]).includes("UNREAD"),...(metadata?{sender:title(list(r.payload?.headers??[]).find(h=>String(h.name).toLowerCase()==="from")?.value).slice(0,160),starred:list(r.labelIds??[]).includes("STARRED"),important:list(r.labelIds??[]).includes("IMPORTANT"),...(widgetBrandMetadata?widgetGmailBrandFields(list(r.payload?.headers??[])):{}),...(typeof r.snippet==="string"?{preview:r.snippet.slice(0,240)}:{})}:{})}}if(typeof r.isRead!=="boolean")throw Error("invalid_read_status");return {id:id(r.id),title:title(r.subject),at:instant(r.receivedDateTime),unread:!r.isRead,...(metadata?{sender:title(r.from?.emailAddress?.name||r.from?.emailAddress?.address).slice(0,160),...(mailListMetadata===true||widgetBrandMetadata===true?senderDomainFields(r.from?.emailAddress?.address):{}),...(typeof r.bodyPreview==='string'?{preview:r.bodyPreview.slice(0,240)}:{}),...(typeof r.importance==='string'?{important:r.importance==='high'}:{}),...(typeof r.flag?.flagStatus==='string'?{starred:r.flag.flagStatus==='flagged'}:{}),...(mailListMetadata===true&&typeof r.hasAttachments==='boolean'?{hasAttachments:r.hasAttachments}:{})}:{})}}

function normalizeEvent(provider,r,metadata=false,includeReminders=false,defaults,includeAllDay=false){if(r.status==="cancelled"||r.isCancelled===true)return {skip:"cancelled"};const day=r.isAllDay===true||r.start?.date!==undefined||r.end?.date!==undefined;let dates={};if(day){if(!includeAllDay)return {skip:"all_day_not_supported"};try{dates=providerAllDayDates(provider,r)}catch{return {skip:"all_day_timezone_unavailable"}}}const start=day&&provider==="gmail"?dates.startDate+"T00:00:00.000Z":provider==="gmail"?instant(r.start?.dateTime):utcGraph(r.start),end=day&&provider==="gmail"?dates.endDate+"T00:00:00.000Z":provider==="gmail"?instant(r.end?.dateTime):utcGraph(r.end);if(end<=start)throw Error("invalid_event_interval");const privateEvent=provider==="gmail"?["private","confidential"].includes(r.visibility):["private","confidential"].includes(r.sensitivity);const reminders=includeReminders&&!privateEvent?readProviderReminders(provider,r,defaults):null;return {id:id(r.id),...(reminders?{reminders}:{}),title:privateEvent?"Privát esemény":title(provider==="gmail"?r.summary:r.subject),start,end,...dates,...(metadata&&!privateEvent?{location:title(provider==='gmail'?r.location:r.location?.displayName).slice(0,240)}:{})}}

// Keep legacy reads sequential. For opted-in pages, a bounded batch overlaps
// provider HTTP requests while the production transport serializes grant checks.
export async function mapGmailMetadata(messages,read,{parallel=false,signal}={}){
 const out=[],width=parallel?4:1;
 for(let i=0;i<messages.length;i+=width){
  if(signal?.aborted)throw Error('request_aborted');
  const batch=messages.slice(i,i+width);
  const settled=await Promise.allSettled(batch.map(m=>Promise.resolve().then(()=>read(m))));
  const failure=settled.find(x=>x.status==='rejected');
  if(failure)throw failure.reason;
  out.push(...settled.map(x=>x.value));
 }
 return out;
}

function createReadAdapter({provider,getJson,gmailLabel='INBOX',onMailPagingRejected=()=>{},verifyMailNext=async()=>false,widgetMetadata=false,widgetPreview=false,mailListMetadata=false,widgetBrandMetadata=false,includeCalendarReminders=false,includeAllDay=false,calendarId=undefined,mailSince=undefined}){if(!["gmail","outlook","m365"].includes(provider)||typeof getJson!=="function")throw Error("invalid_adapter");if(mailSince!==undefined)mailSince=instant(mailSince);const google=provider==="gmail";const safeMailNext=async(v,signal)=>{try{return graphNext(v,GRAPH_MAIL)}catch(e){if(e?.message!=="unsafe_graph_nextlink")throw e;if(await verifyMailNext(v,{signal})===true)return v;throw e}};const read=(url,headers={},signal)=>getJson(url,{method:"GET",headers,signal});return Object.freeze({
 async inbox({cursor=null,pageSize=20,signal}={}){if(!Number.isInteger(pageSize)||pageSize<1||pageSize>50)throw Error("invalid_page_size");if(google){const data=await read(query(GMAIL,{...gmailListFilter(gmailLabel),...(mailSince===undefined?{}:{q:[gmailListFilter(gmailLabel).q,'after:'+Math.floor(Date.parse(mailSince)/1000)].filter(Boolean).join(' ')}),maxResults:pageSize,pageToken:googleNext(cursor),fields:"messages(id),nextPageToken"}),{},signal);const messages=list(data.messages??[]);if(messages.length>pageSize)throw Error("invalid_provider_response");const rows=await mapGmailMetadata(messages,async m=>{const mid=id(m.id);const r=await read(query(GMAIL+"/"+encodeURIComponent(mid),{format:"metadata",metadataHeaders:"Subject",fields:"id,internalDate,labelIds,payload(headers)"+(widgetPreview?",snippet":"")})+(widgetMetadata?"&metadataHeaders=From":""),{},signal);if(r.id!==mid)throw Error("message_id_mismatch");return normalizeMail(provider,r,widgetMetadata,false,widgetBrandMetadata)},{parallel:mailSince!==undefined,signal});return {rows,next:googleNext(data.nextPageToken),warnings:[]}}const url=(await safeMailNext(cursor,signal))??query(GRAPH_MAIL,{"$select":"id,subject,receivedDateTime,isRead"+(widgetMetadata?",from,importance,flag":"")+(widgetPreview?",bodyPreview":"")+(mailListMetadata===true?",hasAttachments":""),"$top":pageSize,"$orderby":"receivedDateTime desc",...(mailSince===undefined?{}:{"$filter":"receivedDateTime ge "+instant(mailSince)})});const data=await read(url,{Prefer:'IdType="ImmutableId"'},signal);const rows=list(data.value).map(r=>normalizeMail(provider,r,widgetMetadata,mailListMetadata,widgetBrandMetadata));try{return {rows,next:await safeMailNext(data["@odata.nextLink"],signal),warnings:[]}}catch(e){if(e?.message!=="unsafe_graph_nextlink")throw e;onMailPagingRejected(graphInboxLinkShape(data["@odata.nextLink"]));return {rows,next:null,warnings:[{code:"mail_pagination_unverified"}],paginationComplete:false}}},
 async calendar({start,end,cursor=null,pageSize=50,signal}){start=instant(start);end=instant(end);if(end<=start||Date.parse(end)-Date.parse(start)>93*86400000||!Number.isInteger(pageSize)||pageSize<1||pageSize>100)throw Error("invalid_calendar_window");const base=calendarId===undefined?(google?GCAL:GRAPH_CAL):calendarCollectionBase(provider,calendarId);const url=google?query(base,{timeMin:start,timeMax:end,singleEvents:true,orderBy:"startTime",showDeleted:false,maxResults:pageSize,pageToken:googleNext(cursor),fields:"nextPageToken,"+(includeCalendarReminders?"defaultReminders(method,minutes),":"")+"items(id,summary,start,end,status,visibility"+(widgetMetadata?",location":"")+(includeCalendarReminders?",reminders(useDefault,overrides(method,minutes))":"")+")"}):graphNext(cursor,base)??query(base,{startDateTime:start,endDateTime:end,"$select":"id,subject,start,end,isAllDay,isCancelled,sensitivity"+(includeAllDay?",originalStartTimeZone,originalEndTimeZone":"")+(widgetMetadata?",location":"")+(includeCalendarReminders?",isReminderOn,reminderMinutesBeforeStart":""),"$top":pageSize});const data=await read(url,google?{}:{Prefer:'outlook.timezone="UTC", IdType="ImmutableId"'},signal);const rows=[],warnings=[];for(const r of list(google?data.items??[]:data.value)){const row=normalizeEvent(provider,r,widgetMetadata,includeCalendarReminders,data.defaultReminders,includeAllDay);if(row.skip){warnings.push({code:row.skip});continue}rows.push(row)}return {rows,next:google?googleNext(data.nextPageToken):graphNext(data["@odata.nextLink"],base),warnings}}
})}
export {createReadAdapter,normalizeMail};
