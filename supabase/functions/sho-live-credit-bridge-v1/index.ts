import {closedUtcWindow,fetchProviderCosts} from './provider-costs.mjs';
import {ledgerAction} from './ledger-service.mjs';

const env=(key:string)=>Deno.env.get(key)?.trim()||'';
const ttl=300_000;
let cache:{at:number;windowEnd:number;value:Record<string,unknown>}|null=null;
let inFlight:Promise<Record<string,unknown>>|null=null;
const origin=env('SHO_BILLING_ORIGIN');

function response(body:object,status=200,requestOrigin:string|null=null){
 const headers:Record<string,string>={'Cache-Control':'private, no-store','Vary':'Origin'};
 if(origin&&requestOrigin===origin)Object.assign(headers,{'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Methods':'POST, OPTIONS','Access-Control-Allow-Headers':'authorization, apikey, content-type, x-client-info'});
 return Response.json(body,{status,headers});
}

Deno.serve(async(req)=>{
 const requestOrigin=req.headers.get('origin');
 if(requestOrigin&&requestOrigin!==origin)return response({error:'origin_denied'},403);
 if(req.method==='OPTIONS')return response({},200,requestOrigin);
 if(req.method!=='POST')return response({error:'method_not_allowed'},405,requestOrigin);
 let body:any;
 try{const raw=await req.text();if(raw.length>4096)return response({error:'body_too_large'},413,requestOrigin);body=JSON.parse(raw||'{}');if(!body||typeof body!=='object'||Array.isArray(body))throw Error('invalid');}catch{return response({error:'invalid_body'},400,requestOrigin);}
 const action=body.action||'cost_status';
 if(!['cost_status','ledger_probe','ledger_status','ledger_anchor','ledger_adjust'].includes(action))return response({error:'invalid_action'},400,requestOrigin);
 const auth=req.headers.get('authorization')||'';
 const base=env('SUPABASE_URL'),anon=env('SUPABASE_ANON_KEY');
 const allow=new Set(env('SHO_BILLING_ALLOWED_USER_IDS').split(',').map(x=>x.trim()).filter(Boolean));
 if(!/^Bearer [^\s]+$/.test(auth))return response({error:'unauthorized'},401,requestOrigin);
 if(!base||!anon||!allow.size)return response({error:'authorization_not_configured'},503,requestOrigin);
 let userId='';
 try{
  const who=await fetch(base+'/auth/v1/user',{headers:{Authorization:auth,apikey:anon},redirect:'error',signal:AbortSignal.timeout(4500)});
  if(!who.ok)return response({error:'unauthorized'},401,requestOrigin);
  const user=await who.json();
  if(typeof user.id!=='string'||!allow.has(user.id))return response({error:'forbidden'},403,requestOrigin);
  userId=user.id;
 }catch{return response({error:'auth_unavailable'},503,requestOrigin);}
 // Explicit authorization for organization-wide billing; no arbitrary profile or query input.
 if(action!=='cost_status')return response(await ledgerAction(body,userId,base),200,requestOrigin);
 const window=closedUtcWindow(Date.now());
 if(cache&&cache.windowEnd===window.endTime&&Date.now()-cache.at<(cache.value.costStatus==='PROVIDER_REPORTED'?ttl:30_000))return response(cache.value,200,requestOrigin);
 if(!inFlight){
  inFlight=fetchProviderCosts({key:env('OPENAI_ADMIN_KEY'),organizationId:env('OPENAI_ORGANIZATION_ID'),window})
   .then(value=>{cache={at:Date.now(),windowEnd:window.endTime,value};return value;})
   .finally(()=>{inFlight=null;});
 }
 return response(await inFlight,200,requestOrigin);
});
