// Connect One read-only primary inbox/calendar snapshot adapter. Injected transport MUST be authenticated and account-bound; no token handling, no delta/write support, no live use until authorization and UAT.
const GMAIL="https://gmail.googleapis.com/gmail/v1/users/me/messages", GCAL="https://www.googleapis.com/calendar/v3/calendars/primary/events", GRAPH_MAIL="https://graph.microsoft.com/v1.0/me/mailFolders/inbox/messages", GRAPH_CAL="https://graph.microsoft.com/v1.0/me/calendarView";
function query(base,params){return base+"?"+Object.entries(params).filter(([,v])=>v!==undefined&&v!==null).map(([k,v])=>encodeURIComponent(k)+"="+encodeURIComponent(String(v))).join("&")}

function instant(v){if(typeof v!=="string"||!/(Z|[+-]\d{2}:\d{2})$/i.test(v)||!Number.isFinite(Date.parse(v)))throw Error("invalid_timestamp");return new Date(v).toISOString()}

function list(v){if(!Array.isArray(v))throw Error("invalid_provider_response");return v}

function id(v){if(typeof v!=="string"||!v.trim()||v.length>512||v==="."||v==="..")throw Error("invalid_provider_id");return v}

function title(v){return typeof v==="string"?v.slice(0,512):""}

function utcGraph(v){if(!v||v.timeZone!=="UTC"||typeof v.dateTime!=="string")throw Error("unexpected_graph_timezone");return instant(v.dateTime.endsWith("Z")?v.dateTime:v.dateTime+"Z")}

function graphNext(v,base){if(v===undefined||v===null)return null;if(typeof v!=="string"||!v.startsWith(base+"?")||v.includes("#")||/[\r\n]/.test(v)||v.length>16000)throw Error("unsafe_graph_nextlink");return v}

function googleNext(v){if(v===undefined||v===null)return null;if(typeof v!=="string"||!v||v.length>16000)throw Error("invalid_page_token");return v}

function normalizeMail(provider,r){if(provider==="gmail"){if(typeof r.internalDate!=="string"||!/^\d+$/.test(r.internalDate))throw Error("invalid_internal_date");return {id:id(r.id),title:title(list(r.payload?.headers??[]).find(h=>String(h.name).toLowerCase()==="subject")?.value),at:new Date(Number(r.internalDate)).toISOString(),unread:list(r.labelIds??[]).includes("UNREAD")}}if(typeof r.isRead!=="boolean")throw Error("invalid_read_status");return {id:id(r.id),title:title(r.subject),at:instant(r.receivedDateTime),unread:!r.isRead}}

function normalizeEvent(provider,r){if(r.status==="cancelled"||r.isCancelled===true)return {skip:"cancelled"};if(r.isAllDay===true||r.start?.date||r.end?.date)return {skip:"all_day_not_supported"};const start=provider==="gmail"?instant(r.start?.dateTime):utcGraph(r.start),end=provider==="gmail"?instant(r.end?.dateTime):utcGraph(r.end);if(end<=start)throw Error("invalid_event_interval");const privateEvent=provider==="gmail"?["private","confidential"].includes(r.visibility):["private","confidential"].includes(r.sensitivity);return {id:id(r.id),title:privateEvent?"Privát esemény":title(provider==="gmail"?r.summary:r.subject),start,end}}

function createReadAdapter({provider,getJson}){if(!["gmail","outlook","m365"].includes(provider)||typeof getJson!=="function")throw Error("invalid_adapter");const google=provider==="gmail";const read=(url,headers={},signal)=>getJson(url,{method:"GET",headers,signal});return Object.freeze({
 async inbox({cursor=null,pageSize=20,signal}={}){if(!Number.isInteger(pageSize)||pageSize<1||pageSize>50)throw Error("invalid_page_size");if(google){const data=await read(query(GMAIL,{labelIds:"INBOX",maxResults:pageSize,pageToken:googleNext(cursor),fields:"messages(id),nextPageToken"}),{},signal);const rows=[];for(const m of list(data.messages??[])){const mid=id(m.id);const r=await read(query(GMAIL+"/"+encodeURIComponent(mid),{format:"metadata",metadataHeaders:"Subject",fields:"id,internalDate,labelIds,payload(headers)"}),{},signal);if(r.id!==mid)throw Error("message_id_mismatch");rows.push(normalizeMail(provider,r))}return {rows,next:googleNext(data.nextPageToken),warnings:[]}}const url=graphNext(cursor,GRAPH_MAIL)??query(GRAPH_MAIL,{"$select":"id,subject,receivedDateTime,isRead","$top":pageSize,"$orderby":"receivedDateTime desc"});const data=await read(url,{Prefer:'IdType="ImmutableId"'},signal);return {rows:list(data.value).map(r=>normalizeMail(provider,r)),next:graphNext(data["@odata.nextLink"],GRAPH_MAIL),warnings:[]}},
 async calendar({start,end,cursor=null,pageSize=50,signal}){start=instant(start);end=instant(end);if(end<=start||Date.parse(end)-Date.parse(start)>93*86400000||!Number.isInteger(pageSize)||pageSize<1||pageSize>100)throw Error("invalid_calendar_window");const base=google?GCAL:GRAPH_CAL;const url=google?query(base,{timeMin:start,timeMax:end,singleEvents:true,orderBy:"startTime",showDeleted:false,maxResults:pageSize,pageToken:googleNext(cursor),fields:"nextPageToken,items(id,summary,start,end,status,visibility)"}):graphNext(cursor,base)??query(base,{startDateTime:start,endDateTime:end,"$select":"id,subject,start,end,isAllDay,isCancelled,sensitivity","$top":pageSize});const data=await read(url,google?{}:{Prefer:'outlook.timezone="UTC", IdType="ImmutableId"'},signal);const rows=[],warnings=[];for(const r of list(google?data.items??[]:data.value)){const row=normalizeEvent(provider,r);if(row.skip){warnings.push({code:row.skip});continue}rows.push(row)}return {rows,next:google?googleNext(data.nextPageToken):graphNext(data["@odata.nextLink"],base),warnings}}
})}
export {createReadAdapter};
