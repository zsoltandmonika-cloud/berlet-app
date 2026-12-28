// Candidate internal Edge endpoint. Deploy only with dedicated HMAC secret,
// a restricted DB login for the existing session/device verifier, and tested receipts.
// Existing VAPID keys and service credentials remain in the Edge environment.
import {createClient} from 'npm:@supabase/supabase-js@2.57.2';
import webpush from 'npm:web-push@3.6.7';
import {Pool} from 'npm:pg@8.16.3';
import {dispatchVerifiedDeparturePush} from './contract.mjs';
let verifier:Pool|null=null;
const env=(key:string)=>Deno.env.get(key)||'';
function response(status:number,accepted=false){
 return Response.json({accepted},{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
}
async function main(req:Request){
 if(req.method!=='POST'||req.headers.has('origin'))return response(403);
 if(env('CO_DEPARTURE_PUSH_ENABLED')!=='true')return response(503);
 const secret=env('CO_DEPARTURE_PUSH_SECRET_HEX'),dbUrl=env('CO_DEPARTURE_SESSION_DB_URL');
 if(!/^[a-f0-9]{64}$/.test(secret)||!dbUrl)return response(503);
 const reader=req.body?.getReader();if(!reader)return response(400);
 let total=0;const parts:Uint8Array[]=[];
 try{while(true){const {done,value}=await reader.read();if(done)break;total+=value.byteLength;if(total>2048){await reader.cancel();return response(413)}parts.push(value)}}finally{reader.releaseLock()}
 const joined=new Uint8Array(total);let offset=0;for(const p of parts){joined.set(p,offset);offset+=p.length}
 const raw=new TextDecoder('utf-8',{fatal:true}).decode(joined);
 let admin:ReturnType<typeof createClient>|null=null;
 function db(){
  if(admin)return admin;
  const url=env('SUPABASE_URL'),modern=env('SUPABASE_SECRET_KEYS');
  let key=env('SUPABASE_SERVICE_ROLE_KEY');
  if(modern){try{key=JSON.parse(modern).default||key}catch{}}
  if(!url||!key)throw Error('unavailable');
  admin=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});return admin;
 }
 const result=await dispatchVerifiedDeparturePush({
  raw,signature:req.headers.get('x-sho-departure-signature')||'',secret,
  authorizeSessionDevice:async(r:{ownerId:string,sessionId:string,profile:string,deviceId:string})=>{
   // Reuse the already audited private verifier, not a browser JWT or public RPC.
   verifier??=new Pool({connectionString:dbUrl,max:1,connectionTimeoutMillis:5000,query_timeout:5000,statement_timeout:5000});
   const q=await verifier.query('SELECT sho_connect_one_private.resolve_mail_push_device($1::uuid,$2::uuid,$3,NULL,$4::uuid) AS id',[r.ownerId,r.sessionId,r.profile,r.deviceId]);
   return q.rows[0]?.id===r.deviceId;
  },
  findDevice:async(r:{ownerId:string,profile:string,deviceId:string})=>{
   const profile=r.profile==='z'?'zsolt':'monika';
   const q=await db().from('sho_push_devices_v3').select('id,user_id,profile_key,endpoint,p256dh,auth_secret,enabled,last_test_at').eq('id',r.deviceId).eq('user_id',r.ownerId).eq('profile_key',profile).eq('enabled',true).maybeSingle();
   return q.error?null:q.data;
  },
  claim:async(eventId:string)=>{
   const q=await db().from('sho_connect_one_departure_push_receipts').insert({event_id:eventId});
   if(q.error){if(q.error.code==='23505')return false;throw Error('receipt_unavailable')}
   return true;
  },
  deliver:async(d:{endpoint:string,p256dh:string,auth_secret:string},p:{expiresAt:number})=>{
   const q=await db().from('sho_push_vapid_v3').select('public_key,private_key').eq('singleton',1).single();
   if(q.error||!q.data)throw Error('push_key_unavailable');
   const ttl=Math.floor((p.expiresAt-Date.now())/1000);if(ttl<1)return false;
   const result=await webpush.sendNotification({endpoint:d.endpoint,keys:{p256dh:d.p256dh,auth:d.auth_secret}},JSON.stringify(p),{TTL:Math.min(60,ttl),timeout:10000,vapidDetails:{subject:'https://zsoltandmonika-cloud.github.io/berlet-app/sh9/',publicKey:q.data.public_key,privateKey:q.data.private_key}});
   return result.statusCode>=200&&result.statusCode<300;
  }
 });
 return response(result.status,result.accepted);
}
Deno.serve(async req=>{try{return await main(req)}catch{return response(503)}});
