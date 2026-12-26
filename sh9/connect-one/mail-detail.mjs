import {graphFolderBase} from './mail-folders.mjs';
// Read-only message detail contract. HTML remains untrusted data; render only in the isolated mail renderer.
export const MAX_BODY=200000,MAX_RECIPIENTS=500;
export function validGraphMessageId(id){return typeof id==='string'&&/^[A-Za-z0-9_+=-]{1,512}$/.test(id)}
export function graphMessageUrl(id,folder='inbox'){
 if(!validGraphMessageId(id))throw Error('invalid_message_id');
 return graphFolderBase(folder)+'/messages/'+encodeURIComponent(id)+'?%24select=id%2Csubject%2Cfrom%2CtoRecipients%2CccRecipients%2CreceivedDateTime%2CisRead%2ChasAttachments%2Cbody';
}
const clip=(v,n)=>typeof v==='string'?v.slice(0,n):'';
function person(x){const a=x?.emailAddress;if(!a||typeof a!=='object')return null;return {name:clip(a.name,512),address:clip(a.address,512)}}
function people(x){if(!Array.isArray(x))return [];return x.slice(0,MAX_RECIPIENTS).map(person).filter(Boolean)}
export function normalizeGraphMessage(r,id){
 if(!r||r.id!==id||!validGraphMessageId(id)||typeof r.isRead!=='boolean'||typeof r.hasAttachments!=='boolean'||typeof r.receivedDateTime!=='string'||!Number.isFinite(Date.parse(r.receivedDateTime))||!/(Z|[+-]\d{2}:\d{2})$/i.test(r.receivedDateTime))throw Error('invalid_message_response');
 const bodyFormat=typeof r.body?.contentType==='string'?r.body.contentType.toLowerCase():'';
 if(!['text','html'].includes(bodyFormat)||typeof r.body.content!=='string')throw Error('message_text_unavailable');
 return {id,title:clip(r.subject,512),from:person(r.from),to:people(r.toRecipients),cc:people(r.ccRecipients),at:new Date(r.receivedDateTime).toISOString(),unread:!r.isRead,hasAttachments:r.hasAttachments,bodyFormat,body:clip(r.body.content,MAX_BODY),bodyTruncated:r.body.content.length>MAX_BODY,recipientsTruncated:[r.toRecipients,r.ccRecipients].some(v=>Array.isArray(v)&&v.length>MAX_RECIPIENTS)};
}
export function projectMessageDetail(r){
 const bodyFormat=r?.bodyFormat??'text';if(!['text','html'].includes(bodyFormat))throw Error('invalid_message_response');
 const checkPerson=x=>x===null||x&&typeof x.name==='string'&&x.name.length<=512&&typeof x.address==='string'&&x.address.length<=512;
 const checkList=x=>Array.isArray(x)&&x.length<=MAX_RECIPIENTS&&x.every(v=>v!==null&&checkPerson(v));
 if(!r||!validGraphMessageId(r.id)||typeof r.title!=='string'||r.title.length>512||!checkPerson(r.from)||!checkList(r.to)||!checkList(r.cc)||typeof r.at!=='string'||!Number.isFinite(Date.parse(r.at))||!['unread','hasAttachments','bodyTruncated','recipientsTruncated'].every(k=>typeof r[k]==='boolean')||typeof r.body!=='string'||r.body.length>MAX_BODY)throw Error('invalid_message_response');
 const copy=x=>x===null?null:{name:x.name,address:x.address};
 return {id:r.id,title:r.title,from:copy(r.from),to:r.to.map(copy),cc:r.cc.map(copy),at:r.at,unread:r.unread,hasAttachments:r.hasAttachments,bodyFormat,body:r.body,bodyTruncated:r.bodyTruncated,recipientsTruncated:r.recipientsTruncated};
}
