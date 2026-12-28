// Read-only address book. No shared directory lookup, contact writes, or persistence.
import {recipientAddress} from '../recipient-intelligence.mjs';
export const G_CONTACT_SCOPE='https://www.googleapis.com/auth/contacts.readonly';
export const MS_CONTACT_SCOPE='contacts.read';
const MAX=250;
const name=v=>typeof v==='string'&&!/[\x00-\x1f\x7f]/.test(v)?v.trim().slice(0,120):'';
export function projectContacts(v){
 if(typeof v?.complete!=='boolean'||!Array.isArray(v.rows)||v.rows.length>MAX)throw Error('invalid_recipient_history');
 return {complete:v.complete,rows:v.rows.map(r=>{const email=recipientAddress(r?.email);if(!email||typeof r.name!=='string'||name(r.name)!==r.name)throw Error('invalid_recipient_history');return {email,name:r.name}})};
}
export function createRecipientContacts({account,enabled=false,authorize,fetcher=globalThis.fetch,now=Date.now}){
 if(!['gmail','outlook','m365'].includes(account?.provider)||typeof authorize!=='function')throw Error('invalid_recipient_history');
 return async({signal}={})=>{
  if(!enabled)throw Error('contacts_consent_required');
  const google=account.provider==='gmail',requiredScope=google?G_CONTACT_SCOPE:MS_CONTACT_SCOPE,grant=await authorize({requiredScope});
  if(grant?.accountKey!==account.key||!grant.scopes?.includes(requiredScope)||typeof grant.accessToken!=='string'||!grant.accessToken||/[\r\n]/.test(grant.accessToken)||!Number.isFinite(grant.expiresAt)||grant.expiresAt<=now()+30000)throw Error('contacts_consent_required');
  const url=new URL(google?'https://people.googleapis.com/v1/people/me/connections':'https://graph.microsoft.com/v1.0/me/contacts');
  for(const [k,v] of Object.entries(google?{personFields:'names,emailAddresses',pageSize:String(MAX),sources:'READ_SOURCE_TYPE_CONTACT'}:{'$select':'displayName,emailAddresses','$top':String(MAX)}))url.searchParams.set(k,v);
  if(signal?.aborted)throw Error('request_aborted');
  let r;try{r=await fetcher(url.href,{method:'GET',headers:{Authorization:'Bearer '+grant.accessToken,Accept:'application/json'},cache:'no-store',redirect:'error',signal})}catch{throw Error('recipient_history_unavailable')}
  if(!r.ok)throw Error([401,403].includes(r.status)?'contacts_consent_required':r.status===429?'provider_rate_limited':'recipient_history_unavailable');
  let data;try{data=await r.json()}catch{throw Error('recipient_history_unavailable')}
  const contacts=google?(data.connections??[]):data.value;
  if(!Array.isArray(contacts))throw Error('recipient_history_unavailable');
  const unique=new Map();
  for(const c of contacts.slice(0,MAX)){
   const display=name(google?(c.names?.find?.(n=>n.metadata?.primary)?.displayName??c.names?.[0]?.displayName):c.displayName);
   for(const a of Array.isArray(c.emailAddresses)?c.emailAddresses.slice(0,20):[]){
    const email=recipientAddress(google?a?.value:a?.address);
    if(email&&!unique.has(email.toLowerCase()))unique.set(email.toLowerCase(),{email,name:display});
   }
  }
  return projectContacts({rows:[...unique.values()].slice(0,MAX),complete:contacts.length<=MAX&&unique.size<=MAX&&!(google?data.nextPageToken:data['@odata.nextLink'])});
 };
}
