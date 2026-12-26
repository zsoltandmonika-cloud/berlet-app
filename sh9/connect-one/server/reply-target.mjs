// Read and verify the actual RFC reply destination using the same account grant.
import {validSender} from './mail-identity.mjs';
import {validGraphMessageId} from '../mail-detail.mjs';
import {graphFolderBase} from '../mail-folders.mjs';
export function projectReplyTargets(raw,id){
 if(raw?.id!==id||!Array.isArray(raw.replyTo)||raw.isDraft!==false)throw Error('mail_reply_target_unavailable');
 const list=raw.replyTo.length?raw.replyTo:[raw.from];
 if(!list.length||list.length>50)throw Error('mail_reply_target_unavailable');
 const targets=list.map(x=>x?.emailAddress?.address);
 if(!targets.every(validSender))throw Error('mail_reply_target_unavailable');
 return targets;
}
export async function readReplyTargets({grant,fetcher,signal,messageId,folder}){
 if(!validGraphMessageId(messageId)||folder==='drafts')throw Error('invalid_mail_action');
 if(signal?.aborted)throw Error('request_aborted');
 const url=graphFolderBase(folder)+'/messages/'+encodeURIComponent(messageId)+'?%24select=id%2Cfrom%2CreplyTo%2CisDraft';
 let r;try{r=await fetcher(url,{method:'GET',headers:{Authorization:'Bearer '+grant.accessToken,Accept:'application/json',Prefer:'IdType="ImmutableId"'},cache:'no-store',credentials:'omit',redirect:'error',signal})}catch{throw Error('mail_reply_target_unavailable')}
 if(r.status===401)throw Error('reauthentication_required');
 if(r.status===403)throw Error('provider_permission_denied');
 if(!r.ok)throw Error('mail_reply_target_unavailable');
 let v;try{const reader=r.body.getReader(),chunks=[];let total=0;try{while(true){const {done,value}=await reader.read();if(done)break;total+=value.byteLength;if(total>65536){await reader.cancel();throw Error()}chunks.push(Buffer.from(value))}}finally{reader.releaseLock()}v=JSON.parse(Buffer.concat(chunks).toString('utf8'))}catch{throw Error('mail_reply_target_unavailable')}
 return projectReplyTargets(v,messageId);
}
