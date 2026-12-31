import {makePilotHandler} from './pilot-handler.mjs';
import {runHungarianFollowup} from './paid-synthetic-pilot.mjs';
const origin='https://zsoltandmonika-cloud.github.io';
const headers={'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Methods':'POST, OPTIONS','Access-Control-Allow-Headers':'authorization, apikey, content-type, x-client-info','Cache-Control':'private, no-store','Vary':'Origin'};
const json=(body,status=200)=>Response.json(body,{status,headers});
Deno.serve(async req=>{
 if(req.headers.get('origin')!==origin)return json({ok:false,code:'origin'},403);
 if(req.method==='OPTIONS')return new Response(null,{status:204,headers});
 if(req.method!=='POST')return json({ok:false,code:'method'},405);
 try{
  const raw=await req.text();if(raw.length>120)return json({ok:false,code:'invalid_request'},400);
  const body=JSON.parse(raw);
  const base=Deno.env.get('SUPABASE_URL'),service=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY'),anon=Deno.env.get('SUPABASE_ANON_KEY');
  if(!base||!service||!anon)return json({ok:false,code:'unavailable'},503);
  const rpc=async(name,args)=>{
   const response=await fetch(base+'/rest/v1/rpc/'+name,{method:'POST',headers:{apikey:service,Authorization:'Bearer '+service,'Content-Type':'application/json'},body:JSON.stringify(args),signal:AbortSignal.timeout(6000),redirect:'error'});
   if(!response.ok)throw Error('storage');return response.json();
  };
  const authenticate=async(authorization)=>{
   const response=await fetch(base+'/auth/v1/user',{headers:{authorization,apikey:anon},signal:AbortSignal.timeout(6000),redirect:'error'});
   if(!response.ok)throw Error('auth');return (await response.json()).id;
  };
  const provider=async(payload,credential,signal)=>{
   const response=await fetch('https://api.openai.com/v1/responses',{method:'POST',headers:{Authorization:'Bearer '+credential,'Content-Type':'application/json'},body:JSON.stringify(payload),signal:AbortSignal.any([signal,req.signal]),redirect:'error'});
   if(!response.ok){await response.body?.cancel();throw Error('provider')}
   return response.json();
  };
  const handler=makePilotHandler({authenticate,rpc,provider,runPilot:runHungarianFollowup,followup:true,newId:()=>crypto.randomUUID()});
  const result=await handler({authorization:req.headers.get('authorization'),body,signal:req.signal});
  return json(result.body,result.status);
 }catch{return json({ok:false,code:'pilot_stopped_no_retry'},503)}
});
