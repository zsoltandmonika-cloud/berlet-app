import {graphFolderBase} from './mail-folders.mjs';
// Read-only attachment operations. No arbitrary URLs, remote reference resolution or executable previews.
import {validGraphMessageId} from './mail-detail.mjs';
export const MAX_ATTACHMENT_BYTES=5*1024*1024,MAX_ATTACHMENT_ROWS=50;
export function validAttachmentId(id){return validGraphMessageId(id)}
export function graphAttachmentUrl(messageId,attachmentId=null,folder='inbox'){
 if(!validGraphMessageId(messageId)||attachmentId!==null&&!validAttachmentId(attachmentId))throw Error('invalid_attachment_id');
 const base=graphFolderBase(folder)+'/messages/'+encodeURIComponent(messageId)+'/attachments';
 return attachmentId===null?base+'?%24select=id%2Cname%2Csize%2CcontentType%2CisInline&%24top=50':base+'/'+encodeURIComponent(attachmentId);
}
function filename(v){
 const s=typeof v==='string'?v.replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069/\\:*?"<>|]/g,'_').replace(/^[. ]+|[. ]+$/g,'').slice(0,180):'';
 return s||'attachment.bin';
}
function metadata(r,provider=false){
 if(!r||!validAttachmentId(r.id)||!Number.isSafeInteger(r.size)||r.size<0||typeof r.isInline!=='boolean')throw Error('invalid_attachment_response');
 const kind=provider?({'#microsoft.graph.fileAttachment':'file','#microsoft.graph.itemAttachment':'item','#microsoft.graph.referenceAttachment':'reference'}[r['@odata.type']]??'unknown'):r.kind;
 if(!['file','item','reference','unknown'].includes(kind))throw Error('invalid_attachment_response');
 return {id:r.id,name:filename(r.name),size:r.size,kind,isInline:r.isInline,downloadable:kind==='file'&&r.size<=MAX_ATTACHMENT_BYTES};
}
export function normalizeAttachmentList(data){
 if(!Array.isArray(data?.value))throw Error('invalid_attachment_response');
 return {rows:data.value.slice(0,MAX_ATTACHMENT_ROWS).map(r=>metadata(r,true)),complete:data.value.length<=MAX_ATTACHMENT_ROWS&&!data['@odata.nextLink']};
}
export function projectAttachmentList(data){
 if(!Array.isArray(data?.rows)||data.rows.length>MAX_ATTACHMENT_ROWS||typeof data.complete!=='boolean')throw Error('invalid_attachment_response');
 return {rows:data.rows.map(r=>metadata(r)),complete:data.complete};
}
function bytesLength(v){
 if(typeof v!=='string'||v.length>Math.ceil(MAX_ATTACHMENT_BYTES/3)*4||v.length%4!==0||!/^[A-Za-z0-9+/]*={0,2}$/.test(v))throw Error('invalid_attachment_response');
 return v.length/4*3-(v.endsWith('==')?2:v.endsWith('=')?1:0);
}
export function projectAttachmentFile(data,id,provider=false){
 const r=metadata(data,provider);
 if(r.id!==id||r.kind!=='file')throw Error('unsupported_attachment');
 if(!r.downloadable)throw Error('attachment_too_large');
 const size=bytesLength(data.contentBytes);
 if(size>MAX_ATTACHMENT_BYTES)throw Error('attachment_too_large');
 if(size!==r.size)throw Error('invalid_attachment_response');
 return {...r,contentBytes:data.contentBytes};
}
export function downloadAttachment(file,doc=document){
 const r=projectAttachmentFile(file,file.id);
 const bytes=Uint8Array.from(atob(r.contentBytes),x=>x.charCodeAt(0));
 const url=URL.createObjectURL(new Blob([bytes],{type:'application/octet-stream'}));
 const a=doc.createElement('a');a.href=url;a.download=r.name;a.rel='noopener noreferrer';doc.body.append(a);
 try{a.click()}finally{a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000)}
}
