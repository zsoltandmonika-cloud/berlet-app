// Gmail read-only MIME projection. Browser-facing identifiers never contain attachment tokens.
import {MAX_BODY,projectMessageDetail} from './mail-detail.mjs';
import {MAX_ATTACHMENT_BYTES,MAX_ATTACHMENT_ROWS,projectAttachmentList,projectAttachmentFile} from './mail-attachments.mjs';
const ROOT='https://gmail.googleapis.com/gmail/v1/users/me/messages/';
export const validGmailMessageId=id=>typeof id==='string'&&/^[A-Za-z0-9_-]{1,512}$/.test(id);
export const validGmailPartId=id=>typeof id==='string'&&/^part_(?:0|[1-9][0-9]{0,2})$/.test(id);
const validToken=id=>typeof id==='string'&&/^[A-Za-z0-9_-]{1,2048}$/.test(id);
export function gmailMessageUrl(id){if(!validGmailMessageId(id))throw Error('invalid_message_id');return ROOT+id+'?format=full'}
export function gmailAttachmentUrl(id,token){if(!validGmailMessageId(id)||!validToken(token))throw Error('invalid_attachment_id');return ROOT+id+'/attachments/'+token}
const clip=(v,n)=>typeof v==='string'?v.slice(0,n):'';
const header=(p,n)=>clip(Array.isArray(p?.headers)?p.headers.find(h=>typeof h?.name==='string'&&h.name.toLowerCase()===n)?.value:'',16384);
function mimeParts(raw,id){
 if(!validGmailMessageId(id)||raw?.id!==id||!raw.payload||!Array.isArray(raw.labelIds)||typeof raw.internalDate!=='string'||!/^\d{1,15}$/.test(raw.internalDate)||!Number.isFinite(Date.parse(new Date(Number(raw.internalDate)).toJSON()??'')))throw Error('invalid_message_response');
 const parts=[];function visit(p,depth){
  if(!p||typeof p!=='object'||depth>20||parts.length>=250)throw Error('message_too_large');
  const idx=parts.length;parts.push({p,idx});
  // Do not traverse attached messages or named multipart attachments.
  if(p.filename||/^message\//i.test(p.mimeType??'')||/^attachment\b/i.test(header(p,'content-disposition')))return;
  if(p.parts!==undefined){if(!Array.isArray(p.parts))throw Error('invalid_message_response');for(const child of p.parts)visit(child,depth+1)}
 }visit(raw.payload,0);return parts;
}
function decode(data,max){
 if(typeof data!=='string'||data.length>Math.ceil(max/3)*4+2||!/^[A-Za-z0-9_-]*={0,2}$/.test(data))throw Error('invalid_attachment_response');
 const unpadded=data.replace(/=+$/,'');const buf=Buffer.from(unpadded,'base64url');
 if(buf.length>max||buf.toString('base64url')!==unpadded)throw Error('invalid_attachment_response');
 return buf;
}
function isAttachment(p){return Boolean(p.filename)||/^attachment\b/i.test(header(p,'content-disposition'))||/^inline\b/i.test(header(p,'content-disposition'))&&Boolean(p.body?.attachmentId)}
function attachmentRows(parts){
 return parts.filter(({p})=>isAttachment(p)).map(({p,idx})=>{
 const size=p.body?.size;
 if(!Number.isSafeInteger(size)||size<0)throw Error('invalid_attachment_response');
 const file=typeof p.body?.data==='string'||validToken(p.body?.attachmentId);
 return {p,row:{id:'part_'+idx,name:clip(p.filename,512)||'attachment.bin',size,kind:file?'file':'unknown',isInline:/^inline\b/i.test(header(p,'content-disposition'))}};
 });
}
function displayPerson(s){return s?{name:s.slice(0,512),address:''}:null}
export function normalizeGmailMessage(raw,id){
 const parts=mimeParts(raw,id);
 const candidate=parts.filter(({p})=>!isAttachment(p)&&['text/html','text/plain'].includes(p.mimeType?.toLowerCase())&&typeof p.body?.data==='string');
 const selected=(candidate.find(({p})=>p.mimeType.toLowerCase()==='text/html')??candidate[0])?.p;
 if(!selected)throw Error('message_text_unavailable');
 const bytes=decode(selected.body.data,2*1024*1024);
 if(selected.body.size!==bytes.length)throw Error('invalid_message_response');
 const charset=/charset\s*=\s*["']?([A-Za-z0-9._-]+)/i.exec(header(selected,'content-type'))?.[1]??'utf-8';
 let body;try{body=new TextDecoder(charset).decode(bytes)}catch{throw Error('message_text_unavailable')}
 const from=header(raw.payload,'from'),to=header(raw.payload,'to'),cc=header(raw.payload,'cc');
 // Keep raw display headers; no naive splitting quoted RFC address lists.
 return projectMessageDetail({id,title:header(raw.payload,'subject').slice(0,512),from:displayPerson(from),to:to?[displayPerson(to)]:[],cc:cc?[displayPerson(cc)]:[],at:new Date(Number(raw.internalDate)).toISOString(),unread:raw.labelIds.includes('UNREAD'),hasAttachments:attachmentRows(parts).length>0,bodyFormat:selected.mimeType.toLowerCase()==='text/html'?'html':'text',body:body.slice(0,MAX_BODY),bodyTruncated:body.length>MAX_BODY,recipientsTruncated:[from,to,cc].some(s=>s.length>512)});
}
export function normalizeGmailAttachments(raw,id){
 const rows=attachmentRows(mimeParts(raw,id));return projectAttachmentList({rows:rows.slice(0,MAX_ATTACHMENT_ROWS).map(x=>x.row),complete:rows.length<=MAX_ATTACHMENT_ROWS});
}
export async function readGmailAttachment(raw,id,partId,readExternal){
 if(!validGmailPartId(partId))throw Error('invalid_attachment_id');
 const found=attachmentRows(mimeParts(raw,id)).slice(0,MAX_ATTACHMENT_ROWS).find(x=>x.row.id===partId);
 if(!found||found.row.kind!=='file')throw Error('unsupported_attachment');
 if(found.row.size>MAX_ATTACHMENT_BYTES)throw Error('attachment_too_large');
 const p=found.p;let data=p.body.data;
 if(typeof data!=='string'){
  if(!validToken(p.body.attachmentId))throw Error('invalid_attachment_id');
  const result=await readExternal(p.body.attachmentId);
  if(result?.size!==found.row.size)throw Error('invalid_attachment_response');data=result.data;
 }
 const buf=decode(data,MAX_ATTACHMENT_BYTES);
 if(buf.length!==found.row.size)throw Error('invalid_attachment_response');
 return projectAttachmentFile({...found.row,contentBytes:buf.toString('base64')},partId);
}
