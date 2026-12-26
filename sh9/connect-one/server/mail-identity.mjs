// Server-only account identity check, based on the same delegated grant as the action.
export const GRAPH_MAIL_IDENTITY='https://graph.microsoft.com/v1.0/me?$select=mail,userPrincipalName';
export const validSender=v=>typeof v==='string'&&v.length<=254&&/^[^\s<>(),;:"\\@]+@[A-Za-z0-9](?:[A-Za-z0-9.-]*[A-Za-z0-9])?\.[A-Za-z]{2,63}$/.test(v);
export async function readMailIdentity({grant,fetcher,signal}){
 if(signal?.aborted)throw Error('request_aborted');
 let r;try{r=await fetcher(GRAPH_MAIL_IDENTITY,{method:'GET',headers:{Authorization:'Bearer '+grant.accessToken,Accept:'application/json'},cache:'no-store',credentials:'omit',redirect:'error',signal})}catch{throw Error('mail_identity_unavailable')}
 if(r.status===401)throw Error('reauthentication_required');
 if(r.status===403)throw Error('provider_permission_denied');
 if(!r.ok)throw Error('mail_identity_unavailable');
 let v;try{const reader=r.body.getReader(),chunks=[];let total=0;try{while(true){const {done,value}=await reader.read();if(done)break;total+=value.byteLength;if(total>16384){await reader.cancel();throw Error()}chunks.push(Buffer.from(value))}}finally{reader.releaseLock()}v=JSON.parse(Buffer.concat(chunks).toString('utf8'))}catch{throw Error('mail_identity_unavailable')}
 // Use only the mailbox address. A UPN is not necessarily a deliverable mailbox address.
 if(!validSender(v?.mail))throw Error('mail_identity_unavailable');
 return v.mail;
}
