// Read-only, authenticated owner telemetry. No access to raw reports or worker credentials.
const origin='https://zsoltandmonika-cloud.github.io';
const headers={'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Methods':'POST, OPTIONS','Access-Control-Allow-Headers':'authorization, apikey, content-type, x-client-info','Cache-Control':'private, no-store','Vary':'Origin','X-Content-Type-Options':'nosniff'};
const reply=(data,status=200)=>Response.json(data,{status,headers});
export function createStatusHandler({fetcher=globalThis.fetch,env=k=>Deno.env.get(k)}={}){
 return async req=>{
  if(req.method==='OPTIONS')return new Response(null,{status:204,headers});
  if(req.method!=='POST'||req.headers.get('origin')!==origin)return reply({error:'DENIED'},403);
  const auth=req.headers.get('authorization')||'';
  if(!auth.startsWith('Bearer ')||auth.length>8192)return reply({error:'LOGIN_REQUIRED'},401);
  const base=env('SUPABASE_URL'),anon=env('SUPABASE_ANON_KEY'),service=env('SUPABASE_SERVICE_ROLE_KEY');
  if(!base||!anon||!service)return reply({error:'UNAVAILABLE'},503);
  try{
   const who=await fetcher(base+'/auth/v1/user',{headers:{authorization:auth,apikey:anon},signal:AbortSignal.timeout(6000),redirect:'error',cache:'no-store'});
   if(!who.ok)return reply({error:'LOGIN_REQUIRED'},401);
   const id=(await who.json()).id;
   if(typeof id!=='string'||!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(id))return reply({error:'LOGIN_REQUIRED'},401);
   // No caller-supplied owner or report selector is accepted.
   const response=await fetcher(base+'/rest/v1/rpc/sho_kistesho_status_v1',{method:'POST',headers:{apikey:service,authorization:'Bearer '+service,'content-type':'application/json'},body:JSON.stringify({p_owner:id}),signal:AbortSignal.timeout(6000),redirect:'error',cache:'no-store'});
   if(!response.ok)return reply({error:'UNAVAILABLE'},503);
   const data=await response.json();
   if(!data)return reply({error:'DENIED'},403);
   if(data.schema!=='kistesho.status/1')return reply({error:'UNAVAILABLE'},503);
   return reply(data);
  }catch{return reply({error:'UNAVAILABLE'},503)}
 }
}
