// Server-to-server only. Browser lacks the one-use grant and nonce.
import {createReviewedRelayService,validRelayId} from './reviewed-relay.mjs';
const json=(body,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}});
const no=(code,status=503)=>json({ok:false,code},status);
const statuses={busy:409,denied:403,cancelled:499,invalid_request:400,invalid_response:502,terminal_unverified:503,coordinator_unknown:503,unavailable:503};
Deno.serve(async req=>{
 if(req.method!=='POST'||req.headers.has('origin')||new URL(req.url).search)return no('denied',403);
 const auth=req.headers.get('authorization')??'';
 if(!/^Bearer [A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(auth)||auth.length>16400)return no('denied',401);
 try{
  const base=Deno.env.get('SUPABASE_URL'),service=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY'),anon=Deno.env.get('SUPABASE_ANON_KEY');
  if(!base||!service||!anon)return no('unavailable');
  if(!/^application\/json(?:\s*;|$)/i.test(req.headers.get('content-type')??''))return no('invalid_request',400);
  const rd=req.body?.getReader();if(!rd)return no('invalid_request',400);
  let size=0,raw='';const decoder=new TextDecoder('utf-8',{fatal:true});
  try{while(true){const {done,value}=await rd.read();if(done)break;size+=value.byteLength;if(size>64000){await rd.cancel();return no('invalid_request',400)}raw+=decoder.decode(value,{stream:true})}raw+=decoder.decode()}finally{rd.releaseLock()}
  let body;try{body=JSON.parse(raw)}catch{return no('invalid_request',400)}
  const profile=body&&Object.hasOwn(body,'profile')?body.profile:'zsolt';
  if(!['zsolt','monika'].includes(profile))return no('invalid_request',400);
  const claims=JSON.parse(atob(auth.slice(7).split('.')[1].replace(/-/g,'+').replace(/_/g,'/')));
  const verifyIdentity=async()=>{
   if(req.signal.aborted||!validRelayId(claims.sub)||!validRelayId(claims.session_id)||claims.role!=='authenticated'||claims.aud!=='authenticated'||claims.iss!==base+'/auth/v1'||claims.exp<=Date.now()/1000||claims.is_anonymous===true)return null;
   const r=await fetch(base+'/auth/v1/user',{headers:{authorization:auth,apikey:anon},redirect:'error',signal:AbortSignal.any([req.signal,AbortSignal.timeout(6000)])});
   if(!r.ok)return null;const u=await r.json();return u.id===claims.sub&&u.is_anonymous!==true?{ownerId:u.id,sessionId:claims.session_id,profile}:null;
  };
  const rpc=async(name,args)=>{
   const r=await fetch(base+'/rest/v1/rpc/'+name,{method:'POST',headers:{apikey:service,Authorization:'Bearer '+service,'Content-Type':'application/json'},body:JSON.stringify(args),redirect:'error',signal:AbortSignal.timeout(6000)});
   if(!r.ok)throw Error('rpc_failed');return r.json();
  };
  const result=await createReviewedRelayService({rpc,verifyIdentity,fetcher:fetch})({body,signal:req.signal});
  return json(result,result.ok?200:Object.hasOwn(statuses,result.code)?statuses[result.code]:503);
 }catch{return no('unavailable')}
});
