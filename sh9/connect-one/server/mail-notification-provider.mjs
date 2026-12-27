// Read-only incremental provider adapter. Trusted server only, no browser cursor input.
// Gmail history: https://developers.google.com/workspace/gmail/api/reference/rest/v1/users.history/list
// Graph message delta: https://learn.microsoft.com/graph/delta-query-messages
import {accountKey} from '../account-model.mjs';
const GOOGLE='https://gmail.googleapis.com/gmail/v1/users/me/';
const GRAPH='https://graph.microsoft.com/v1.0/me/mailFolders/inbox/messages/delta';
const id=v=>typeof v==='string'&&v.length>0&&v.length<=512&&!/[\x00-\x20\x7f]/.test(v);
const historyId=v=>typeof v==='string'&&/^[1-9]\d{0,29}$/.test(v);
const token=v=>typeof v==='string'&&v.length>0&&v.length<=12000&&!/[\x00-\x20\x7f\\]/.test(v);
const rows=v=>{if(!Array.isArray(v))throw Error('invalid_notification_changes');return v};
function query(url,params){return url+'?'+new URLSearchParams(params)}
function cursorOf(raw,provider){
 if(raw===null)return null;
 let c;try{c=JSON.parse(raw)}catch{throw Error('invalid_notification_cursor')}
 if(!c||Object.keys(c).sort().join(',')!=='observedAt,provider,token,v'||c.v!==1||c.provider!==provider||!Number.isSafeInteger(c.observedAt)||c.observedAt<0||!(provider==='gmail'?historyId(c.token):token(c.token)))throw Error('invalid_notification_cursor');
 return c;
}
function graphLink(value){
 if(!token(value))throw Error('unsafe_notification_delta_link');
 const u=new URL(value);
 // Deliberately fail closed on alternate paths until a real account proves them.
 if(u.origin!=='https://graph.microsoft.com'||u.username||u.password||u.hash||u.pathname.toLowerCase()!==new URL(GRAPH).pathname.toLowerCase()||!u.search)throw Error('unsafe_notification_delta_link');
 return u.href;
}
function encode(provider,t,observedAt){return JSON.stringify({v:1,provider,token:t,observedAt})}
function readGraphEvent(r){
 if(r?.['@removed'])return null;
 if(!id(r?.id)||typeof r.isRead!=='boolean'||typeof r.receivedDateTime!=='string'||!/(Z|[+-]\d{2}:\d{2})$/i.test(r.receivedDateTime)||!Number.isFinite(Date.parse(r.receivedDateTime)))throw Error('invalid_notification_changes');
 return {id:r.id,unread:!r.isRead,receivedAt:Date.parse(r.receivedDateTime)};
}
export function createMailNotificationProvider({authorize,fetcher=globalThis.fetch,clock=Date.now,maxPages=10}){
 if(typeof authorize!=='function'||typeof fetcher!=='function'||!Number.isInteger(maxPages)||maxPages<1||maxPages>20)throw Error('invalid_notification_provider');
 return async function readChanges({binding,cursor=null,signal}){
  const {provider,profile,connectionId}=binding,key=accountKey(profile,provider,connectionId),previous=cursorOf(cursor,provider),observedAt=clock();
  if(!Number.isSafeInteger(observedAt)||observedAt<0||previous&&previous.observedAt>observedAt)throw Error('invalid_notification_time');
  async function get(url){
   if(signal?.aborted)throw Error('request_aborted');
   const grant=await authorize(binding,{signal});
   if(!grant||grant.accountKey!==key||typeof grant.accessToken!=='string'||!grant.accessToken||/[\r\n]/.test(grant.accessToken)||!Number.isFinite(grant.expiresAt)||grant.expiresAt<=clock()+30000)throw Error('reauthentication_required');
   const res=await fetcher(url,{method:'GET',headers:{Authorization:'Bearer '+grant.accessToken,Accept:'application/json',...(provider==='gmail'?{}:{Prefer:'IdType="ImmutableId"'})},cache:'no-store',credentials:'omit',redirect:'error',signal:signal??AbortSignal.timeout(15000)});
   if(!res.ok){const e=Error('notification_provider_failed');e.status=res.status;throw e}
   return res.json();
  }
  if(provider==='gmail'){
   async function baseline(reset=false){
    const p=await get(query(GOOGLE+'profile',{fields:'historyId'}));
    if(!historyId(p.historyId))throw Error('invalid_notification_changes');
    return {complete:true,cursor:encode(provider,p.historyId,observedAt),events:[],reset};
   }
   if(!previous)return baseline();
   const ids=new Set(),pages=new Set();let page=null,last=null;
   for(let i=0;i<maxPages;i++){
    let d;try{d=await get(query(GOOGLE+'history',{startHistoryId:previous.token,historyTypes:'messageAdded',maxResults:'100',fields:'historyId,nextPageToken,history(messagesAdded(message(id)))',...(page?{pageToken:page}:{})}))}catch(e){if(e.status===404)return baseline(true);throw e}
    // Only messagesAdded; label changes never qualify.
    if(!historyId(d.historyId)||BigInt(d.historyId)<BigInt(previous.token))throw Error('invalid_notification_changes');
    last=d.historyId;
    for(const h of rows(d.history??[]))for(const m of rows(h.messagesAdded??[])){
     if(!id(m?.message?.id)||!/^[A-Za-z0-9_-]+$/.test(m.message.id))throw Error('invalid_notification_changes');
     ids.add(m.message.id);if(ids.size>100)return {complete:false};
    }
    if(!d.nextPageToken){page=null;break}
    if(!token(d.nextPageToken)||pages.has(d.nextPageToken))throw Error('invalid_notification_changes');
    page=d.nextPageToken;pages.add(page);
   }
   if(page)return {complete:false};
   const events=[];
   for(const mid of ids){
    let m;try{m=await get(query(GOOGLE+'messages/'+encodeURIComponent(mid),{format:'metadata',fields:'id,internalDate,labelIds'}))}catch(e){if(e.status===404)continue;throw e}
    if(m.id!==mid||typeof m.internalDate!=='string'||!/^\d+$/.test(m.internalDate)||!Number.isSafeInteger(Number(m.internalDate)))throw Error('invalid_notification_changes');
    const labels=rows(m.labelIds??[]);
    if(labels.includes('INBOX')&&!labels.some(x=>['DRAFT','SENT','TRASH','SPAM'].includes(x)))events.push({id:mid,receivedAt:Number(m.internalDate),unread:labels.includes('UNREAD')});
   }
   return {complete:true,cursor:encode(provider,last,observedAt),events};
  }
  if(!['outlook','m365'].includes(provider))throw Error('invalid_notification_provider');
  // Graph's created delta can include moves into Inbox. The previous observation
  // watermark prevents older received items being treated as new arrivals.
  const initial=query(GRAPH,{'$select':'id,receivedDateTime,isRead',changeType:'created','$top':'100'});
  async function graphRound(start,reset=false){
   let url=start,final=null;const seen=new Set(),events=new Map();
   for(let i=0;i<maxPages;i++){
    if(seen.has(url))throw Error('invalid_notification_changes');seen.add(url);
    const d=await get(url);
    for(const r of rows(d.value)){
     const ev=readGraphEvent(r);
     if(ev&&previous&&!reset&&ev.receivedAt>=previous.observedAt){events.set(ev.id,ev);if(events.size>100)return {complete:false}}
    }
    if(d['@odata.deltaLink']&&d['@odata.nextLink'])throw Error('invalid_notification_changes');
    if(d['@odata.deltaLink']){final=graphLink(d['@odata.deltaLink']);break}
    url=graphLink(d['@odata.nextLink']);
   }
   return final?{complete:true,cursor:encode(provider,final,observedAt),events:[...events.values()],reset}:{complete:false};
  }
  try{return await graphRound(previous?graphLink(previous.token):initial)}
  catch(e){if(previous&&[404,410].includes(e.status))return graphRound(initial,true);throw e}
 };
}
