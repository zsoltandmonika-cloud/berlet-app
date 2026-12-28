// Dedicated departure push contract, separate from mail. Staged only.
// The receiver must independently verify the signed request, active session,
// authorized profile, enrolled device and one-time receipt before delivery.
import {createHmac,timingSafeEqual} from 'node:crypto';
const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const exact=(x,keys)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
export function validateDeparturePush(value,now=Date.now()){
 if(!exact(value,['ownerId','sessionId','profile','deviceId','issuedAt','payload'])||!['ownerId','sessionId','deviceId'].every(k=>uuid.test(value[k]??''))||!['z','m'].includes(value.profile)||!Number.isSafeInteger(value.issuedAt)||Math.abs(value.issuedAt-now)>30000)throw Error('invalid_departure_push');
 const p=value.payload;
 if(!(exact(p,['kind','eventId','expiresAt'])||exact(p,['kind','eventId','expiresAt','silent'])&&p.silent===true)||p.kind!=='sho-connect-one-departure-v1'||!uuid.test(p.eventId??'')||!Number.isSafeInteger(p.expiresAt)||p.expiresAt<=now||p.expiresAt>now+60000)throw Error('invalid_departure_push');
 return value;
}
function sign(raw,secret){
 if(!/^[a-f0-9]{64}$/.test(secret??'')||typeof raw!=='string'||raw.length>2048)throw Error('invalid_departure_secret');
 return createHmac('sha256',Buffer.from(secret,'hex')).update(raw).digest('hex');
}
export function verifyDeparturePush(raw,signature,secret,now=Date.now()){
 if(!/^[a-f0-9]{64}$/.test(signature??''))return null;
 try{
  if(!timingSafeEqual(Buffer.from(signature,'hex'),Buffer.from(sign(raw,secret),'hex')))return null;
  return validateDeparturePush(JSON.parse(raw),now);
 }catch{return null}
}
export function createDeparturePushDelivery({supabaseUrl,secret,fetcher=globalThis.fetch,clock=Date.now}){
 const url=new URL(supabaseUrl);
 if(url.origin!==supabaseUrl||!/^https:\/\/[a-z0-9]+\.supabase\.co$/.test(supabaseUrl)||!/^[a-f0-9]{64}$/.test(secret??'')||typeof fetcher!=='function')throw Error('invalid_departure_delivery');
 return async({binding,payload,signal})=>{
  const raw=JSON.stringify(validateDeparturePush({ownerId:binding.ownerId,sessionId:binding.sessionId,profile:binding.profile,deviceId:binding.deviceId,issuedAt:clock(),payload},clock()));
  if(signal?.aborted)return {accepted:false};
  const r=await fetcher(url.origin+'/functions/v1/sho-connect-one-departure-push-v1',{method:'POST',headers:{'Content-Type':'application/json','x-sho-departure-signature':sign(raw,secret)},body:raw,credentials:'omit',cache:'no-store',redirect:'error',signal:signal?AbortSignal.any([signal,AbortSignal.timeout(15000)]):AbortSignal.timeout(15000)});
  if(!r.ok)return {accepted:false};
  const data=await r.json();return {accepted:data?.accepted===true};
 };
}
