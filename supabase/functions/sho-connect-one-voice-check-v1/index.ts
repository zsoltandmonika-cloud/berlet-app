// Standalone read-only access check. No inference, no mailbox, no credential output.
const origin='https://zsoltandmonika-cloud.github.io';
const model='gpt-realtime-2.1-mini';
const headers={'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Methods':'POST, OPTIONS','Access-Control-Allow-Headers':'authorization, apikey, content-type, x-client-info','Cache-Control':'private, no-store','Vary':'Origin'};
const json=(data:unknown,status=200)=>Response.json(data,{status,headers});
async function handler(req:Request){
 if(req.method==='OPTIONS')return new Response(null,{status:204,headers});
 if(req.method!=='POST'||req.headers.get('origin')!==origin)return json({error:'Tiltott kérés'},403);
 const auth=req.headers.get('authorization')||'';
 if(!auth.startsWith('Bearer '))return json({error:'SHO-bejelentkezés szükséges'},401);
 const body=await req.text();
 if(body.length>100)return json({error:'Hibás kérés'},400);
 let data;try{data=JSON.parse(body)}catch{return json({error:'Hibás kérés'},400)}
 if(!data||typeof data!=='object'||Object.keys(data).length!==1||!['z','m'].includes(data.profile))return json({error:'Hibás profil'},400);
 const base=Deno.env.get('SUPABASE_URL'),service=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY'),anon=Deno.env.get('SUPABASE_ANON_KEY');
 if(!base||!service||!anon)return json({error:'Szerverkonfiguráció hiányos'},503);
 const who=await fetch(base+'/auth/v1/user',{headers:{authorization:auth,apikey:anon},signal:AbortSignal.timeout(6000),redirect:'error'});
 if(!who.ok)return json({error:'Jelentkezz be újra a Family Guardban'},401);
 const owner=(await who.json()).id;
 if(typeof owner!=='string'||!owner)return json({error:'Nincs bejelentkezés'},401);
 const r=await fetch(base+'/rest/v1/rpc/sho_lena2_server',{method:'POST',headers:{apikey:service,Authorization:'Bearer '+service,'Content-Type':'application/json'},body:JSON.stringify({p_uid:owner,p_profile:data.profile==='m'?'monika':'zsolt',p_op:'ask',p_value:null}),signal:AbortSignal.timeout(6000),redirect:'error'});
 if(!r.ok)return json({error:'A projektkulcs nem ellenőrizhető'},503);
 const row=await r.json();
 if(!row||row.denied)return json({error:'A profilhoz nincs jogosultságod'},403);
 if(typeof row.credential!=='string'||!row.credential)return json({error:'Nincs beállított projektkulcs'},400);
 const a=await fetch('https://api.openai.com/v1/models/'+model,{headers:{Authorization:'Bearer '+row.credential},signal:AbortSignal.timeout(10000),redirect:'error'});
 let available=false;
 if(a.ok){const m=await a.json();available=m.id===model}else{try{await a.body?.cancel()}catch{}}
 return json({model,available,httpStatus:a.status,checkedAt:new Date().toISOString(),inferenceCalls:0,audioTested:false});
}
Deno.serve(req=>handler(req).catch(()=>json({error:'Az ellenőrzés nem fejeződött be'},503)));
