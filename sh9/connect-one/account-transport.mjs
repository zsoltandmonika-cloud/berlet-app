import {graphSearchUrl,graphSearchPathAllowed} from './server/mailbox-search.mjs';
import {validMailFolder} from './mail-folders.mjs';
import {calendarCollectionBase} from './calendar-collection-id.mjs';
import {gmailMessageUrl,gmailAttachmentUrl} from './gmail-detail.mjs';
import {validReadableMailFolder,graphFolderIdUrl,graphFolderUnreadUrl,projectFolderUnread,graphFolderPageUrl,matchesFolderPage} from './mail-folders.mjs';
// Connect One: authenticated transport boundary for READ operations only.
// The trusted broker must validate the server-side owner session, account membership,
// provider identity, consent and expiry. A UI profile string is NOT authentication.
import {accountKey} from './account-model.mjs';
import {graphMessageUrl} from './mail-detail.mjs';
import {graphAttachmentUrl} from './mail-attachments.mjs';
import {isGraphInboxPage,isGraphInboxPath,graphInboxReference,matchesGraphInboxReference,graphInboxLinkShape} from './graph-inbox-route.mjs';
const GRAPH_USER='https://graph.microsoft.com/v1.0/me?$select=id';
const GRAPH_INBOX='https://graph.microsoft.com/v1.0/me/mailFolders/inbox?$select=id';

const allowed = Object.freeze({
 gmail: [
  ['https://gmail.googleapis.com', /^\/gmail\/v1\/users\/me\/messages(?:\/[A-Za-z0-9_-]+)?$/],
  ['https://gmail.googleapis.com', /^\/gmail\/v1\/users\/me\/labels(?:\/[A-Za-z0-9_-]{1,134})?$/],
  ['https://www.googleapis.com', /^\/calendar\/v3\/calendars\/primary\/events$/]
 ],
 outlook: [['https://graph.microsoft.com', /^\/v1\.0\/me\/calendarView$/]],
 m365: [['https://graph.microsoft.com', /^\/v1\.0\/me\/calendarView$/]]
});
function checkedUrl(provider, raw, identity=null, lookup=false, detailId=null, attachment=null,folder='inbox',folderPage=false,folderIdentity=null,gmailAttachment=null,collectionBase=null,mailboxSearchUser=undefined) {
 if(typeof raw!=='string'||raw.length>20000||/[\u0000-\u001f\u007f\\]/.test(raw))throw Error('unsafe_provider_url');
 const graph=provider==='outlook'||provider==='m365';
 const inbox=graph&&(isGraphInboxPage(raw)||matchesGraphInboxReference(graphInboxReference(raw),identity));
 const fixedLookup=graph&&lookup&&(raw===GRAPH_USER||raw===graphFolderIdUrl(folder)||raw===graphFolderUnreadUrl(folder));
 const fixedDetail=graph&&detailId!==null&&raw===graphMessageUrl(detailId,folder);
 const fixedAttachment=graph&&attachment!==null&&raw===graphAttachmentUrl(attachment.messageId,attachment.attachmentId,folder);
 const fixedGoogleAttachment=provider==='gmail'&&gmailAttachment!==null&&raw===gmailAttachmentUrl(gmailAttachment.messageId,gmailAttachment.token);
 const fixedPage=graph&&folderPage&&matchesFolderPage(raw,folder,folderIdentity);
 const mailboxSearch=graph&&mailboxSearchUser!==undefined&&graphSearchPathAllowed(raw,mailboxSearchUser);
 if(raw.includes(' ')&&!inbox&&!fixedPage&&!mailboxSearch)throw Error('unsafe_provider_url');
 const u=new URL(raw);
 const selectedCollection=collectionBase!==null&&raw.startsWith(collectionBase+'?')&&u.origin===new URL(collectionBase).origin&&u.pathname===new URL(collectionBase).pathname;
 if(u.username||u.password||u.hash||!(mailboxSearch||selectedCollection||fixedGoogleAttachment||fixedPage||fixedAttachment||fixedDetail||fixedLookup||inbox&&u.origin==='https://graph.microsoft.com'&&(isGraphInboxPath(u.pathname)||matchesGraphInboxReference(graphInboxReference(raw),identity))||allowed[provider]?.some(([origin,path])=>u.origin===origin&&path.test(u.pathname))))throw Error('unsafe_provider_url');
 return u.href;
}
function checkedHeaders(headers={}) {
 const out={Accept:'application/json'};
 for(const [key,value] of Object.entries(headers)){
  if(key.toLowerCase()!=='prefer'||typeof value!=='string'||value.length>150||/[\r\n]/.test(value))throw Error('unsafe_header');
  out.Prefer=value;
 }
 return out;
}
export function createAccountTransport({account, authorize, fetcher=globalThis.fetch, now=Date.now,calendarId=undefined,serializeGrants=false}){
 const key=accountKey(account.profile,account.provider,account.id);
 if(key!==account.key||typeof authorize!=='function'||typeof fetcher!=='function')throw Error('invalid_transport');
 const binding=Object.freeze({key,profile:account.profile,provider:account.provider,id:account.id});
 let grantQueue=Promise.resolve();
 const nextGrant=()=>{if(!serializeGrants)return authorize(binding);const pending=grantQueue.then(()=>authorize(binding));grantQueue=pending.catch(()=>{});return pending};
 let identity=null;const folderIdentities=new Map(),collectionBase=calendarId===undefined?null:calendarCollectionBase(account.provider,calendarId);
 async function request(raw,{method='GET',headers={},signal}={},lookup=false,detailId=null,attachment=null,folder='inbox',folderPage=false,folderIdentity=null,gmailAttachment=null,mailboxSearchUser=undefined){
  if(method!=='GET')throw Error('read_only_transport');
  const url=checkedUrl(binding.provider,raw,identity,lookup,detailId,attachment,folder,folderPage,folderIdentity,gmailAttachment,collectionBase,mailboxSearchUser), safe=checkedHeaders(headers);
  if(signal?.aborted)throw Error('request_aborted');
  // Call the trusted broker for every request so it can enforce revocation and expiry.
  const grant=await nextGrant();
  if(!grant||grant.accountKey!==key||typeof grant.accessToken!=='string'||!grant.accessToken||/[\r\n]/.test(grant.accessToken)||!Number.isFinite(grant.expiresAt)||grant.expiresAt<=now()+30000)throw Error('reauthentication_required');
  if(signal?.aborted)throw Error('request_aborted');
  const response=await fetcher(url,{method:'GET',headers:{...safe,Authorization:'Bearer '+grant.accessToken},redirect:'error',cache:'no-store',credentials:'omit',signal});
  if(response.status===401)throw Error('reauthentication_required');
  if(response.status===403)throw Error('provider_permission_denied');
  if(response.status===429)throw Error('provider_rate_limited');
  if(!response.ok){const e=new Error('provider_request_failed');e.providerStatus=response.status;throw e;}
  if(detailId!==null||attachment!==null||gmailAttachment!==null){
   const max=attachment?.attachmentId||gmailAttachment?8*1024*1024:2097152;
   const reader=response.body?.getReader();if(!reader)throw Error('invalid_message_response');
   const chunks=[];let total=0;try{while(true){const {done,value}=await reader.read();if(done)break;total+=value.byteLength;if(total>max){await reader.cancel();throw Error(attachment||gmailAttachment?'attachment_too_large':'message_too_large')}chunks.push(Buffer.from(value))}}finally{reader.releaseLock()}
   try{return JSON.parse(Buffer.concat(chunks).toString('utf8'))}catch{throw Error('invalid_message_response')}
  }
  return response.json();
 }
 const getJson=(raw,options)=>request(raw,options);
 getJson.readGmailMessage=async(id,{signal}={})=>{
  if(binding.provider!=='gmail')throw Error('unsupported_message_provider');
  return request(gmailMessageUrl(id),{signal},false,id);
 };
 getJson.readGmailAttachment=async(messageId,token,{signal}={})=>{
  if(binding.provider!=='gmail')throw Error('unsupported_message_provider');
  return request(gmailAttachmentUrl(messageId,token),{signal},false,null,null,'inbox',false,null,{messageId,token});
 };
 getJson.readInboxMessage=async(id,{signal,folder='inbox'}={})=>{
  if(!['outlook','m365'].includes(binding.provider))throw Error('unsupported_message_provider');
  return request(graphMessageUrl(id,folder),{headers:{Prefer:'IdType="ImmutableId", outlook.body-content-type="html"'},signal},false,id,null,folder);
 };
 getJson.readInboxAttachments=async(messageId,attachmentId=null,{signal,folder='inbox'}={})=>{
  if(!['outlook','m365'].includes(binding.provider))throw Error('unsupported_message_provider');
  return request(graphAttachmentUrl(messageId,attachmentId,folder),{headers:{Prefer:'IdType="ImmutableId"'},signal},false,null,{messageId,attachmentId},folder);
 };
 getJson.readFolderUnread=async(folder,{signal}={})=>{
  if(!['outlook','m365'].includes(binding.provider)||!validReadableMailFolder(folder))throw Error('invalid_mail_folder');
  const data=await request(graphFolderUnreadUrl(folder),{signal},true,null,null,folder);
  return projectFolderUnread(data?.unreadItemCount);
 };
 getJson.readFolderPage=async(folder,{cursor=null,pageSize=50,signal,mailListMetadata=false,mailSince=undefined}={})=>{
  if(!['outlook','m365'].includes(binding.provider)||!validReadableMailFolder(folder))throw Error('invalid_mail_folder');
  async function verify(raw){
   if(matchesFolderPage(raw,folder))return true;
   const ref=graphInboxReference(raw);if(!ref)return false;
   if(!folderIdentities.has(folder)){
    const user=await request(GRAPH_USER,{signal},true);
    const f=await request(graphFolderIdUrl(folder),{headers:{Prefer:'IdType="ImmutableId"'},signal},true,null,null,folder);
    const valid=v=>typeof v==='string'&&/^[A-Za-z0-9_~+=.-]{1,512}$/.test(v)&&v!=='.'&&v!=='..';
    if(!valid(user?.id)||!valid(f?.id))return false;
    folderIdentities.set(folder,{user:user.id,folder:f.id});
   }
   return matchesFolderPage(raw,folder,folderIdentities.get(folder));
  }
  const raw=cursor??graphFolderPageUrl(folder,pageSize,mailListMetadata,mailSince);
  if(!await verify(raw))throw Error('unsafe_graph_nextlink');
  const data=await request(raw,{headers:{Prefer:'IdType="ImmutableId"'},signal},false,null,null,folder,true,folderIdentities.get(folder));
  const next=data?.['@odata.nextLink']??null;
  if(next!==null&&!await verify(next)){
   console.warn('CONNECT_ONE_MAIL_PAGING_DIAG '+graphInboxLinkShape(next));return {data,next:null,rejected:true};
  }
  return {data,next,rejected:false};
 };
 getJson.readMailboxFolderId=async(folder,{signal}={})=>{
  if(!['outlook','m365'].includes(binding.provider)||!validMailFolder(folder))throw Error('invalid_mail_folder');
  const data=await request(graphFolderIdUrl(folder),{headers:{Prefer:'IdType="ImmutableId"'},signal},true,null,null,folder);
  return data?.id;
 };
 getJson.readGraphMailboxSearch=async(query,{cursor=null,signal}={})=>{
  if(!['outlook','m365'].includes(binding.provider))throw Error('unsupported_message_provider');
  let userId=null;
  async function verify(raw){
   if(graphSearchPathAllowed(raw,userId))return true;
   // Only consult the current user's own identity, never an identity from the link.
   if(!userId){const u=await request(GRAPH_USER,{signal},true);userId=u?.id??null;}
   return graphSearchPathAllowed(raw,userId);
  }
  const raw=cursor??graphSearchUrl(query);
  if(!await verify(raw))throw Error('unsafe_graph_nextlink');
  const data=await request(raw,{headers:{Prefer:'IdType="ImmutableId"'},signal},false,null,null,'inbox',false,null,null,userId);
  const next=data?.['@odata.nextLink']??null;
  if(next!==null&&!await verify(next))return {data,next:null,rejected:true};
  return {data,next,rejected:false};
 };
 getJson.verifyInboxNext=async(raw,{signal}={})=>{
  if(!['outlook','m365'].includes(binding.provider))return false;
  if(isGraphInboxPage(raw))return true;
  const ref=graphInboxReference(raw);if(!ref)return false;
  if(!identity){
   const user=await request(GRAPH_USER,{signal},true);
   const folder=await request(GRAPH_INBOX,{headers:{Prefer:'IdType="ImmutableId"'},signal},true);
   const valid=v=>typeof v==='string'&&/^[A-Za-z0-9_~+=.-]{1,512}$/.test(v)&&v!=='.'&&v!=='..';
   if(!valid(user?.id)||!valid(folder?.id))return false;
   identity=Object.freeze({user:user.id,folder:folder.id});
  }
  return matchesGraphInboxReference(ref,identity);
 };
 return Object.freeze(getJson);
}
