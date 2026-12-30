// Only an explicit message open may call this helper; background reads stay read-only.
// Reuse the current account/session-scoped mail-action contract. Never retry automatically.
import {validMailFolder} from './mail-folders.mjs';
export async function markOpenedMail({api,profile,connection,detail,folder,gmailLabel,enabled,signal,isActive=()=>true,timeoutMs=5000}){
 if(enabled!==true||detail?.unread!==true||!['gmail','outlook','m365'].includes(connection?.provider)||typeof detail.id!=='string'||!detail.id)return 'skipped';
 const gmail=connection.provider==='gmail';
 if(gmail?(folder!==undefined||gmailLabel==='DRAFT'):(!validMailFolder(folder??'inbox')||folder==='drafts'))return 'skipped';
 if(signal?.aborted||!isActive())return 'cancelled';
 const ctl=new AbortController();
 let finish;
 const cancelled=new Promise(resolve=>{finish=resolve});
 const cancel=()=>{ctl.abort();finish('cancelled')};
 signal?.addEventListener('abort',cancel,{once:true});
 const timer=setTimeout(()=>{ctl.abort();finish('unconfirmed')},timeoutMs);
 const active=()=>!ctl.signal.aborted&&!signal?.aborted&&isActive();
 try{
  return await Promise.race([cancelled,(async()=>{
   try{
    if(!active())return 'cancelled';
    const identity=await api.mailIdentity(profile,connection,{signal:ctl.signal});
    if(!active())return 'cancelled';
    if(identity?.capabilities?.markRead!==true||typeof identity.address!=='string'||!identity.address)return 'unavailable';
    const result=await api.mailAction(profile,connection,{signal:ctl.signal,mailAction:{action:'mark-read',confirmed:true,expectedSender:identity.address,messageId:detail.id,...(gmail?{}:{folder:folder??'inbox'}),isRead:true}});
    return active()&&result?.action==='mark-read'&&result.accepted===true?'read':'unconfirmed';
   }catch(e){
    if(signal?.aborted||!isActive())return 'cancelled';
    if(!ctl.signal.aborted&&e?.message==='session_changed')throw e;
    return 'unconfirmed';
   }
  })()]);
 }finally{clearTimeout(timer);signal?.removeEventListener('abort',cancel)}
}
