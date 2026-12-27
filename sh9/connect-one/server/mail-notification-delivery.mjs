// Oracle -> trusted signed Edge webhook. Never send provider tokens or a browser JWT.
import {createHmac} from 'node:crypto';
export function createMailPushDelivery({supabaseUrl,secret,fetcher=globalThis.fetch,clock=Date.now}){
 const u=new URL(supabaseUrl);
 if(u.origin!==supabaseUrl||!/^https:\/\/[a-z0-9]+\.supabase\.co$/.test(supabaseUrl)||!/^[a-f0-9]{64}$/.test(secret??'')||typeof fetcher!=='function')throw Error('invalid_mail_push_configuration');
 const url=u.origin+'/functions/v1/sho-connect-one-mail-push-v1';
 return async ({binding,payload,signal})=>{
  const raw=JSON.stringify({ownerId:binding.ownerId,profile:binding.profile,deviceId:binding.deviceId,issuedAt:clock(),payload});
  const signature=createHmac('sha256',Buffer.from(secret,'hex')).update(raw).digest('hex');
  const response=await fetcher(url,{method:'POST',headers:{'Content-Type':'application/json','x-sho-mail-signature':signature},body:raw,redirect:'error',cache:'no-store',credentials:'omit',signal:signal?AbortSignal.any([signal,AbortSignal.timeout(15000)]):AbortSignal.timeout(15000)});
  if(!response.ok)return {accepted:false};
  const data=await response.json();return {accepted:data?.accepted===true};
 };
}
