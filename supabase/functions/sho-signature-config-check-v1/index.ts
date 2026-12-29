// Read-only administrator check. Never expose the configured identifier or keys.
const expected='7a2567dee619c6d0cbb615017a421a1431413cc9ed5af5b24bb3406d37abd84d';
const json=(body:unknown,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'private, no-store'}});
async function digest(s:string){return new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s)))}
async function equal(a:string,b:string){const [x,y]=await Promise.all([digest(a),digest(b)]);let diff=0;for(let i=0;i<x.length;i++)diff|=x[i]^y[i];return diff===0}
Deno.serve(async(req)=>{
 try{
  if(req.method!=='POST')return json({error:'method_not_allowed'},405);
  const admin=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  const bearer=req.headers.get('authorization')||'';
  if(!admin||!bearer.startsWith('Bearer ')||!(await equal(bearer.slice(7),admin)))return json({error:'administrator_required'},403);
  const v=Deno.env.get('SHO_LENA_SIGNATURE_VOICE_ID')||'';
  const hex=Array.from(await digest(v),b=>b.toString(16).padStart(2,'0')).join('');
  return json({service:'sho-signature-config-check-v1',voiceConfigured:v.length>0,voiceIdMatches:hex===expected,pilotEnabled:Deno.env.get('SHO_LENA_SIGNATURE_PILOT_ENABLED')==='true',inferenceCalls:0,databaseWrites:0,checkedAt:new Date().toISOString()});
 }catch{return json({error:'configuration_check_failed'},503)}
});
