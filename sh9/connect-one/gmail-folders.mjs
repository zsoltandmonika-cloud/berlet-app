// Read-only Gmail label projection. No client-supplied query or provider URL.
const ROOT='https://gmail.googleapis.com/gmail/v1/users/me/labels';
export const GMAIL_LABELS=Object.freeze({INBOX:'Beérkezett',SENT:'Elküldött',DRAFT:'Piszkozatok',STARRED:'Csillagozott',SPAM:'Levélszemét',TRASH:'Törölt elemek',ARCHIVE:'Archívum'});
export function validGmailLabel(v){return typeof v==='string'&&(Object.hasOwn(GMAIL_LABELS,v)||/^Label_[A-Za-z0-9_-]{1,128}$/.test(v))}
export function gmailListFilter(label='INBOX'){
 if(!validGmailLabel(label))throw Error('invalid_mail_folder');
 if(label==='ARCHIVE')return {q:'-in:inbox -in:drafts -in:spam -in:trash'};
 return {labelIds:label,...(['SPAM','TRASH'].includes(label)?{includeSpamTrash:true}:{})};
}
export function projectGmailLabels(rows){
 if(!Array.isArray(rows)||rows.length>300)throw Error('invalid_provider_response');
 const seen=new Set();
 return rows.map(r=>{
  if(!validGmailLabel(r?.id)||seen.has(r.id)||typeof r.name!=='string'||!r.name.trim()||r.name.length>512||r.unread!==null&&(!Number.isSafeInteger(r.unread)||r.unread<0))throw Error('invalid_provider_response');
  seen.add(r.id);return {id:r.id,name:r.name,unread:r.unread};
 });
}
export async function readGmailLabels(getJson,{signal}={}){
 const data=await getJson(ROOT+'?fields=labels(id,name,type)',{signal});
 if(!Array.isArray(data?.labels)||data.labels.length>300)throw Error('invalid_provider_response');
 const custom=data.labels.filter(x=>x?.type==='user'&&validGmailLabel(x.id)&&!Object.hasOwn(GMAIL_LABELS,x.id));
 const out=Object.entries(GMAIL_LABELS).map(([id,name])=>({id,name,unread:null})).concat(custom.map(x=>({id:x.id,name:x.name,unread:null})));
 // Lazy counts are requested separately to avoid hundreds of provider calls.
 return projectGmailLabels(out);
}
export async function readGmailLabelCount(getJson,id,{signal}={}){
 if(!validGmailLabel(id))throw Error('invalid_mail_folder');
 if(id==='ARCHIVE')return null; // No canonical Gmail archive counter.
 const d=await getJson(ROOT+'/'+encodeURIComponent(id)+'?fields=id,messagesUnread',{signal});
 if(d?.id!==id||!Number.isSafeInteger(d.messagesUnread)||d.messagesUnread<0)throw Error('invalid_provider_response');
 return d.messagesUnread;
}
