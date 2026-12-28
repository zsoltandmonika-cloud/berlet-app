// Read-only sent-recipient metadata. No bodies, subjects, BCC or persistence.
// Bounded initial lookup. Never follow arbitrary provider pagination URLs.
import {recipientAddress} from '../recipient-intelligence.mjs';
import {projectRecipientHistory} from './calendar-recipient-history.mjs';
import {validGmailMessageId} from '../gmail-detail.mjs';
const DAY=86400000,WINDOW=90*DAY,MAX=40;
const clean=v=>typeof v==='string'&&!/[\x00-\x1f\x7f]/.test(v)?v.trim().slice(0,120):'';
export function parseSentMailboxList(raw){
 if(typeof raw!=='string'||raw.length>16384||/[\x00-\x1f\x7f]/.test(raw))return [];
 const parts=[];let start=0,quote=false,angle=false,escape=false;
 for(let i=0;i<raw.length;i++){
  const c=raw[i];if(escape){escape=false;continue}
  if(quote&&c==='\\'){escape=true;continue}
  if(c==='"'){quote=!quote;continue}
  if(!quote){if(c==='<'){if(angle)return [];angle=true}else if(c==='>'){if(!angle)return [];angle=false}else if(c===','&&!angle){parts.push(raw.slice(start,i));start=i+1}}
 }
 if(quote||angle||escape)return [];parts.push(raw.slice(start));
 if(parts.length>50)return [];
 return parts.flatMap(part=>{
  const v=part.trim(),direct=recipientAddress(v);if(direct)return [{email:direct,name:''}];
  const m=/^("(?:[^"\\]|\\[ -~])*"|[^<>,;:@\"()]*)\s*<([^<>]+)>$/.exec(v);
  const email=m&&recipientAddress(m[2]);if(!email)return [];
  // Encoded display-name words are omitted, not guessed.
  const n=m[1].trim().replace(/^"|"$/g,'').replace(/\\([\\"])/g,'$1');
  return [{email,name:n.includes('=?')?'':clean(n)}];
 });
}
function gmailRecipients(raw,id){
 if(raw?.id!==id||!Array.isArray(raw.labelIds)||!raw.labelIds.includes('SENT')||raw.labelIds.includes('DRAFT')||!Array.isArray(raw.payload?.headers))return null;
 const members=[];
 for(const field of ['to','cc']){
  const h=raw.payload.headers.filter(x=>x?.name?.toLowerCase()===field);
  if(h.length===1)members.push(...parseSentMailboxList(h[0].value));
 }
 return {id,at:Number(raw.internalDate),members};
}
function graphRecipients(raw){
 if(typeof raw?.id!=='string'||!raw.id||raw.isDraft!==false||!Array.isArray(raw.toRecipients)||!Array.isArray(raw.ccRecipients))return null;
 const members=[...raw.toRecipients,...raw.ccRecipients].slice(0,100).flatMap(x=>{
  const email=recipientAddress(x?.emailAddress?.address);
  return email?[{email,name:clean(x.emailAddress.name)}]:[];
 });
 return {id:raw.id,at:Date.parse(raw.sentDateTime),members};
}
function aggregate(messages,now,complete){
 const rows=new Map(),groups=new Map(),seen=new Set();
 for(const x of messages){
  if(!x||seen.has(x.id)||!Number.isSafeInteger(x.at)||x.at<now-WINDOW||x.at>now)continue;
  seen.add(x.id);const members=new Map();
  for(const m of x.members){const k=m.email.toLowerCase();if(!members.has(k))members.set(k,m)}
  if(members.size>50)continue;
  for(const [k,m] of members){const old=rows.get(k);rows.set(k,{email:old?.email??m.email,name:x.at>=(old?.lastUsedAt??0)&&m.name?m.name:old?.name||m.name,lastUsedAt:Math.max(x.at,old?.lastUsedAt??0),count:(old?.count??0)+1})}
  if(members.size>1){const k=[...members.keys()].sort().join(';'),old=groups.get(k);groups.set(k,{members:x.at>=(old?.lastUsedAt??0)?[...members.values()]:old.members,lastUsedAt:Math.max(x.at,old?.lastUsedAt??0),count:(old?.count??0)+1})}
 }
 const rank=(a,b)=>b.lastUsedAt-a.lastUsedAt||b.count-a.count;
 return projectRecipientHistory({complete,rows:[...rows.values()].sort(rank).slice(0,150),groups:[...groups.values()].sort(rank).slice(0,15)});
}
export function createMailRecipientHistory({account,enabled=false,authorize,fetcher=globalThis.fetch,now=Date.now}){
 if(!['gmail','outlook','m365'].includes(account?.provider)||typeof account.key!=='string'||typeof authorize!=='function')throw Error('invalid_recipient_history');
 return async({signal}={})=>{
  if(!enabled)throw Error('mail_write_disabled');
  // Existing required read scopes are checked by the account broker.
  const grant=await authorize();
  if(grant?.accountKey!==account.key||typeof grant.accessToken!=='string'||!grant.accessToken||!Number.isFinite(grant.expiresAt)||grant.expiresAt<=now()+30000)throw Error('reauthentication_required');
  const end=now(),google=account.provider==='gmail';
  async function get(url){
   if(signal?.aborted)throw Error('request_aborted');
   let r;try{r=await fetcher(url.href,{method:'GET',headers:{Authorization:'Bearer '+grant.accessToken,Accept:'application/json'},cache:'no-store',redirect:'error',signal})}catch{throw Error('recipient_history_unavailable')}
   if(!r.ok)throw Error(r.status===429?'provider_rate_limited':[401,403].includes(r.status)?'provider_permission_denied':'recipient_history_unavailable');
   let data;try{data=await r.json()}catch{throw Error('recipient_history_unavailable')}
   return data;
  }
  if(!google){
   const u=new URL('https://graph.microsoft.com/v1.0/me/mailFolders/sentitems/messages');
   for(const [k,v] of Object.entries({'$select':'id,sentDateTime,isDraft,toRecipients,ccRecipients','$filter':'sentDateTime ge '+new Date(end-WINDOW).toISOString(),'$orderby':'sentDateTime desc','$top':String(MAX)}))u.searchParams.set(k,v);
   const v=await get(u);if(!Array.isArray(v?.value))throw Error('recipient_history_unavailable');
   return aggregate(v.value.slice(0,MAX).map(graphRecipients),end,v.value.length<=MAX&&!v['@odata.nextLink']);
  }
  const u=new URL('https://gmail.googleapis.com/gmail/v1/users/me/messages');
  u.searchParams.set('labelIds','SENT');u.searchParams.set('q','after:'+Math.floor((end-WINDOW)/1000));u.searchParams.set('maxResults',String(MAX));u.searchParams.set('fields','messages(id),nextPageToken');
  const v=await get(u);if(v?.messages!==undefined&&!Array.isArray(v.messages))throw Error('recipient_history_unavailable');
  const ids=[...new Set((v.messages??[]).slice(0,MAX).map(x=>x.id).filter(validGmailMessageId))],messages=[];
  for(let i=0;i<ids.length;i+=4){
   const batch=await Promise.all(ids.slice(i,i+4).map(async id=>{
    const d=new URL('https://gmail.googleapis.com/gmail/v1/users/me/messages/'+encodeURIComponent(id));
    d.searchParams.set('format','metadata');d.searchParams.append('metadataHeaders','To');d.searchParams.append('metadataHeaders','Cc');d.searchParams.set('fields','id,labelIds,internalDate,payload(headers)');
    return gmailRecipients(await get(d),id);
   }));messages.push(...batch);
  }
  return aggregate(messages,end,!v.nextPageToken&&ids.length===(v.messages??[]).length);
 };
}
