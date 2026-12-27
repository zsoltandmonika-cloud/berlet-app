// Internal HMAC-authenticated webhook, NOT browser-facing. Deploy only as part of
// the approved batch, with gateway verify_jwt=false and a dedicated random secret.
// VAPID and service-role credentials stay in Supabase; Oracle receives neither.
import {createClient} from 'npm:@supabase/supabase-js@2.57.2';
import webpush from 'npm:web-push@3.6.7';
import {dispatchVerifiedMailPush} from './contract.mjs';
function response(status:number,accepted=false){
 return new Response(JSON.stringify({accepted}),{status,headers:{'Content-Type':'application/json','Cache-Control':'no-store'}});
}
async function main(req:Request){
 if(req.method!=='POST'||req.headers.has('origin'))return response(403);
 const secret=Deno.env.get('CO_MAIL_PUSH_SECRET_HEX')||'';
 if(!/^[a-f0-9]{64}$/.test(secret))return response(503);
 const reader=req.body?.getReader();if(!reader)return response(400);
 const parts:Uint8Array[]=[];let total=0;
 try{while(true){const {done,value}=await reader.read();if(done)break;total+=value.byteLength;if(total>4096){await reader.cancel();return response(413)}parts.push(value)}}finally{reader.releaseLock()}
 const joined=new Uint8Array(total);let offset=0;for(const p of parts){joined.set(p,offset);offset+=p.length}
 const raw=new TextDecoder('utf-8',{fatal:true}).decode(joined);
 let admin:ReturnType<typeof createClient>|null=null;
 function db(){
  if(admin)return admin;
  const url=Deno.env.get('SUPABASE_URL')||'';
  const modern=Deno.env.get('SUPABASE_SECRET_KEYS');
  let key=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')||'';
  if(modern){try{key=JSON.parse(modern).default||key}catch{}}
  if(!url||!key)throw Error('unavailable');
  admin=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});return admin;
 }
 const result=await dispatchVerifiedMailPush({
  raw,signature:req.headers.get('x-sho-mail-signature')||'',secret,
  findDevice:async (r:{ownerId:string,profile:string,deviceId:string})=>{
   const profile=r.profile==='z'?'zsolt':'monika',api=db();
   const a=await api.from('hh_profile_access').select('profile_key').eq('user_id',r.ownerId).eq('profile_key',profile).maybeSingle();
   if(a.error||!a.data)return null;
   const d=await api.from('sho_push_devices_v3').select('id,user_id,profile_key,endpoint,p256dh,auth_secret,enabled,last_test_at').eq('id',r.deviceId).eq('user_id',r.ownerId).eq('profile_key',profile).eq('enabled',true).maybeSingle();
   if(d.error)return null;return d.data;
  },
  claim:async(eventId:string)=>{
   const api=db(),r=await api.from('sho_connect_one_mail_push_receipts').insert({event_id:eventId});
   if(r.error){if(r.error.code==='23505')return false;throw Error('receipt_unavailable')}
   return true;
  },
  deliver:async(d:{endpoint:string,p256dh:string,auth_secret:string},p:{expiresAt:number})=>{
   const r=await db().from('sho_push_vapid_v3').select('public_key,private_key').eq('singleton',1).single();
   if(r.error||!r.data)throw Error('push_key_unavailable');
   const ttl=Math.floor((p.expiresAt-Date.now())/1000);if(ttl<1)return false;
   const result=await webpush.sendNotification({endpoint:d.endpoint,keys:{p256dh:d.p256dh,auth:d.auth_secret}},JSON.stringify(p),{TTL:Math.min(60,ttl),timeout:10000,vapidDetails:{subject:'https://zsoltandmonika-cloud.github.io/berlet-app/sh9/',publicKey:r.data.public_key,privateKey:r.data.private_key}});
   return result.statusCode>=200&&result.statusCode<300;
  }
 });
 return response(result.status,result.accepted);
}
Deno.serve(async req=>{try{return await main(req)}catch{return response(503)}});
