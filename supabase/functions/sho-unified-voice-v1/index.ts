// Authenticated, read-only model discovery. No inference and no client secret minting.
import {models,validateStatusRequest} from '../_shared/sho-voice-foundation-v1.mjs';
const origin='https://zsoltandmonika-cloud.github.io';
const headers={'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Methods':'POST, OPTIONS','Access-Control-Allow-Headers':'authorization, apikey, content-type, x-client-info','Cache-Control':'private, no-store','Vary':'Origin'};
const json=(data:unknown,status=200)=>Response.json(data,{status,headers});
async function handler(req:Request){
 if(req.method==='OPTIONS')return new Response(null,{status:204,headers});
 if(req.method!=='POST'||req.headers.get('origin')!==origin)return json({error:'forbidden'},403);
 const auth=req.headers.get('authorization')||'';
 if(!auth.startsWith('Bearer '))return json({error:'authentication_required'},401);
 const body=await req.text();if(body.length>128)return json({error:'invalid_request'},400);
 let data;try{data=validateStatusRequest(JSON.parse(body))}catch{return json({error:'invalid_request'},400)}
 const base=Deno.env.get('SUPABASE_URL'),service=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY'),anon=Deno.env.get('SUPABASE_ANON_KEY');
 if(!base||!service||!anon)return json({error:'configuration_unavailable'},503);
 const who=await fetch(base+'/auth/v1/user',{headers:{authorization:auth,apikey:anon},signal:AbortSignal.timeout(6000),redirect:'error'});
 if(!who.ok)return json({error:'authentication_required'},401);
 const owner=(await who.json()).id;
 if(typeof owner!=='string'||!owner)return json({error:'authentication_required'},401);
 const r=await fetch(base+'/rest/v1/rpc/sho_lena2_server',{method:'POST',headers:{apikey:service,Authorization:'Bearer '+service,'Content-Type':'application/json'},body:JSON.stringify({p_uid:owner,p_profile:data.profile==='m'?'monika':'zsolt',p_op:'ask',p_value:null}),signal:AbortSignal.timeout(6000),redirect:'error'});
 if(!r.ok)return json({error:'profile_check_unavailable'},503);
 const row=await r.json();
 if(!row||row.denied)return json({error:'profile_forbidden'},403);
 if(typeof row.credential!=='string'||!row.credential)return json({error:'project_key_unavailable'},409);
 const results=await Promise.all(Object.entries(models).map(async([purpose,model])=>{
  try{
   const a=await fetch('https://api.openai.com/v1/models/'+encodeURIComponent(model),{headers:{Authorization:'Bearer '+row.credential},signal:AbortSignal.timeout(10000),redirect:'error'});
   const available=a.ok&&(await a.json()).id===model;
   if(!a.ok)await a.body?.cancel();
   return {purpose,model,available,httpStatus:a.status};
  }catch{return {purpose,model,available:false,httpStatus:null}}
 }));
 return json({service:'sho-unified-voice-v1',paidEnabled:false,models:results,checkedAt:new Date().toISOString(),inferenceCalls:0,audioTested:false});
}
Deno.serve(req=>handler(req).catch(()=>json({error:'voice_status_unavailable'},503)));
