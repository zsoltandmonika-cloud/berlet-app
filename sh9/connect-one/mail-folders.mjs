import {senderDomainFields} from './mail-sender-domain.mjs';
// Well-known primary-mailbox folders. No arbitrary path or browser-provided cursor.
import {graphInboxReference} from './graph-inbox-route.mjs';
export const MAIL_FOLDERS=Object.freeze({inbox:'Beérkezett',sentitems:'Elküldött',drafts:'Piszkozatok',archive:'Archívum',junkemail:'Levélszemét',deleteditems:'Törölt elemek'});
export function validMailFolder(v){return typeof v==='string'&&Object.hasOwn(MAIL_FOLDERS,v)}
export function validGraphFolderId(v){return typeof v==='string'&&/^[A-Za-z0-9_~+=.-]{1,512}$/.test(v)&&v!=='.'&&v!=='..'&&!validMailFolder(v.toLowerCase())}
export function isProviderMailFolder(v){return typeof v==='string'&&v.startsWith('id:')&&validGraphFolderId(v.slice(3))}
export function validReadableMailFolder(v){return validMailFolder(v)||isProviderMailFolder(v)}
export function graphFolderBase(folder){
 if(!validReadableMailFolder(folder))throw Error('invalid_mail_folder');
 return 'https://graph.microsoft.com/v1.0/me/mailFolders/'+(isProviderMailFolder(folder)?encodeURIComponent(folder.slice(3)):folder);
}
export function graphFolderIdUrl(folder){return graphFolderBase(folder)+'?$select=id'}
export function graphFolderUnreadUrl(folder){return graphFolderBase(folder)+'?$select=unreadItemCount'}
export function projectFolderUnread(value){
 if(!Number.isSafeInteger(value)||value<0)throw Error('invalid_provider_response');
 return value;
}
export function graphFolderPageUrl(folder,pageSize=50,mailListMetadata=false,mailSince=undefined){
 if(!Number.isInteger(pageSize)||pageSize<1||pageSize>50)throw Error('invalid_page_size');
 if(mailSince!==undefined&&(typeof mailSince!=='string'||!Number.isFinite(Date.parse(mailSince))||new Date(mailSince).toISOString()!==mailSince))throw Error('invalid_timestamp');
 return graphFolderBase(folder)+'/messages?%24select=id%2Csubject%2CreceivedDateTime%2CisRead'+(mailListMetadata===true?'%2Cfrom%2CbodyPreview%2Cflag%2Cimportance%2ChasAttachments':'')+'&%24top='+pageSize+'&%24orderby=receivedDateTime%20desc'+(mailSince===undefined?'':'&%24filter='+encodeURIComponent('receivedDateTime ge '+mailSince));
}
export function matchesFolderPage(raw,folder,identity=null){
 if(!validReadableMailFolder(folder))return false;
 const ref=graphInboxReference(raw);
 if(isProviderMailFolder(folder))return !!ref&&(ref.user===null||ref.user===identity?.user)&&ref.folder===folder.slice(3);
 if(!ref||ref.folder.toLowerCase()!==folder&&validMailFolder(ref.folder.toLowerCase()))return false;
 return (ref.user===null||ref.user===identity?.user)&&(ref.folder.toLowerCase()===folder||ref.folder===identity?.folder);
}
export function filterLoadedMail(rows,query='',unreadOnly=false){
 const q=String(query).trim().toLocaleLowerCase('hu-HU');
 return rows.filter(r=>(!unreadOnly||r.unread)&&(!q||String(r.title).toLocaleLowerCase('hu-HU').includes(q)));
}
export function createFolderReader({folder,transport,mailListMetadata=false,mailSince=undefined}){
 if(!validReadableMailFolder(folder)||typeof transport?.readFolderPage!=='function')throw Error('invalid_mail_folder');
 return {async inbox({cursor=null,pageSize=50,signal}={}){
  const r=await transport.readFolderPage(folder,{cursor,pageSize,signal,...(mailListMetadata===true?{mailListMetadata:true}:{}),...(mailSince===undefined?{}:{mailSince})});
  if(!Array.isArray(r?.data?.value))throw Error('invalid_provider_response');
  const rows=r.data.value.map(x=>{
   if(typeof x?.id!=='string'||!x.id||x.id.length>512||typeof x.isRead!=='boolean'||typeof x.receivedDateTime!=='string'||!/(Z|[+-]\d{2}:\d{2})$/i.test(x.receivedDateTime)||!Number.isFinite(Date.parse(x.receivedDateTime)))throw Error('invalid_provider_response');
   return {id:x.id,title:typeof x.subject==='string'?x.subject.slice(0,512):'',at:new Date(x.receivedDateTime).toISOString(),unread:!x.isRead,...(mailListMetadata===true?{...senderDomainFields(x.from?.emailAddress?.address),...(typeof (x.from?.emailAddress?.name||x.from?.emailAddress?.address)==='string'?{sender:(x.from.emailAddress.name||x.from.emailAddress.address).slice(0,160)}:{}),...(typeof x.bodyPreview==='string'?{preview:x.bodyPreview.slice(0,240)}:{}),...(typeof x.flag?.flagStatus==='string'?{starred:x.flag.flagStatus==='flagged'}:{}),...(typeof x.importance==='string'?{important:x.importance==='high'}:{}),...(typeof x.hasAttachments==='boolean'?{hasAttachments:x.hasAttachments}:{})}:{})};
  });
  return {rows,next:r.next,warnings:r.rejected?[{code:'mail_pagination_unverified'}]:[],paginationComplete:!r.rejected};
 }};
}
