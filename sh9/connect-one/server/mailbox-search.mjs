import {normalizeMail,mapGmailMetadata} from '../provider-read.mjs';
import {normalizeRecord} from '../account-model.mjs';
import {MAIL_FOLDERS,validGraphFolderId,validMailFolder} from '../mail-folders.mjs';
import {validGmailMessageId} from '../gmail-detail.mjs';
import {validGraphMessageId} from '../mail-detail.mjs';
import {validMailSearchQuery,MAIL_PAGE_SIZE} from '../mail-search-model.mjs';
const GMAIL='https://gmail.googleapis.com/gmail/v1/users/me/messages';
function next(v){if(v===undefined||v===null)return null;if(typeof v!=='string'||!v||v.length>16000)throw Error('invalid_snapshot_page');return v}
function gmailUrl(base,params){return base+'?'+new URLSearchParams(params)}
export function graphSearchUrl(q){
 if(!validMailSearchQuery(q)||/["\\]/.test(q))throw Error('invalid_mail_search');
 const params={'$search':'"'+q+'"','$top':String(MAIL_PAGE_SIZE),'$select':'id,subject,receivedDateTime,isRead,from,bodyPreview,importance,flag,hasAttachments,parentFolderId'};
 return 'https://graph.microsoft.com/v1.0/me/messages?'+Object.entries(params).map(([k,v])=>encodeURIComponent(k)+'='+encodeURIComponent(v)).join('&');
}
export function graphSearchPathAllowed(raw,userId=null){
 if(typeof raw!=='string'||raw.length>16000||/[\x00-\x1f\x7f\\#]/.test(raw))return false;
 try{
  const u=new URL(raw);
  if(u.origin!=='https://graph.microsoft.com'||u.username||u.password||u.hash||!u.search)return false;
  return u.pathname==='/v1.0/me/messages'||(typeof userId==='string'&&/^[A-Za-z0-9_~+=.-]{1,512}$/.test(userId)&&userId!=='.'&&userId!=='..'&&u.pathname==='/v1.0/users/'+encodeURIComponent(userId)+'/messages');
 }catch{return false}
}
function gmailFolder(labels){if(!Array.isArray(labels))throw Error('invalid_provider_response');return ['DRAFT','TRASH','SPAM','INBOX','SENT'].find(x=>labels.includes(x))??'ARCHIVE'}
export async function readMailboxSearchPage({account,query,cursor=null,transport,signal}){
 if(!validMailSearchQuery(query))throw Error('invalid_mail_search');
 const check=()=>{if(signal?.aborted)throw Error('request_aborted')};
 check();const rows=[];
 if(account.provider==='gmail'){
  const data=await transport(gmailUrl(GMAIL,{q:query,includeSpamTrash:'true',maxResults:String(MAIL_PAGE_SIZE),fields:'messages(id),nextPageToken',...(cursor===null?{}:{pageToken:cursor})}),{signal});
  const messages=data?.messages??[];
  if(!Array.isArray(messages)||messages.length>MAIL_PAGE_SIZE)throw Error('invalid_provider_response');
  const pageRows=await mapGmailMetadata(messages,async m=>{
   check();if(!validGmailMessageId(m?.id))throw Error('invalid_provider_id');
   const url=gmailUrl(GMAIL+'/'+encodeURIComponent(m.id),{format:'metadata',fields:'id,internalDate,labelIds,payload(headers),snippet'})+'&metadataHeaders=Subject&metadataHeaders=From';
   const raw=await transport(url,{signal});
   if(raw?.id!==m.id)throw Error('message_id_mismatch');
   return {...normalizeRecord(account,'mail',normalizeMail('gmail',raw,true,false,true)),gmailLabel:gmailFolder(raw.labelIds)};
  },{parallel:true,signal});
  check();return {rows:pageRows,next:next(data?.nextPageToken),warnings:[]};
 }
 if(!['outlook','m365'].includes(account.provider))throw Error('invalid_mail_search');
 const result=await transport.readGraphMailboxSearch(query,{cursor,signal});
 if(!Array.isArray(result?.data?.value)||result.data.value.length>MAIL_PAGE_SIZE)throw Error('invalid_provider_response');
 const map=new Map();
 // Resolve real well-known IDs before enabling existing folder-scoped actions.
 // Never assume a search hit belongs to Inbox. Custom folders remain read-only.
 if(result.data.value.length){
  for(const folder of Object.keys(MAIL_FOLDERS)){
   check();
   try{const id=await transport.readMailboxFolderId(folder,{signal});if(validGraphFolderId(id))map.set(id,folder)}
   catch(e){if(e?.providerStatus!==404)throw e}
  }
 }
 for(const raw of result.data.value){
  check();
  if(!validGraphMessageId(raw?.id))throw Error('invalid_provider_id');
  const id=raw.parentFolderId;
  const folder=validMailFolder(id)?id:map.get(id)??(validGraphFolderId(id)?'id:'+id:null);
  if(!folder)throw Error('invalid_mail_folder');
  rows.push({...normalizeRecord(account,'mail',normalizeMail(account.provider,raw,true,true)),folder});
 }
 check();return {rows,next:next(result.next),warnings:result.rejected?[{code:'mail_pagination_unverified'}]:result.next===null&&rows.length===MAIL_PAGE_SIZE?[{code:'search_result_limit'}]:[]};
}
