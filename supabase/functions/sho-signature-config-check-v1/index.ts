// Read-only possession check for an already-known, non-credential voice identifier.
 // No API-key disclosure, database access, paid inference, or authorization grant.
const json=(body:unknown,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'private, no-store'}});
async function digest(s:string){return new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s)))}
async function equal(a:string,b:string){const [x,y]=await Promise.all([digest(a),digest(b)]);let diff=0;for(let i=0;i<x.length;i++)diff|=x[i]^y[i];return diff===0}
Deno.serve(async(req)=>{
 try{
  if(req.method!=='POST')return json({error:'method_not_allowed'},405);
  const reader=req.body?.getReader();
  if(!reader)return json({error:'invalid_request'},400);
  const chunks:Uint8Array[]=[];let total=0;
  while(true){const {value,done}=await reader.read();if(done)break;total+=value.length;if(total>256){await reader.cancel();return json({error:'invalid_request'},400)}chunks.push(value)}
  const body=new Uint8Array(total);let offset=0;for(const c of chunks){body.set(c,offset);offset+=c.length}
  let x;try{x=JSON.parse(new TextDecoder().decode(body))}catch{return json({error:'invalid_request'},400)}
  if(!x||typeof x!=='object'||Array.isArray(x)||Object.keys(x).length!==1||typeof x.voiceId!=='string'||!/^voice_[A-Za-z0-9_-]{1,122}$/.test(x.voiceId))return json({error:'invalid_request'},400);
  const configured=Deno.env.get('SHO_LENA_SIGNATURE_VOICE_ID')||'';
  if(!configured||!(await equal(configured,x.voiceId)))return json({voiceIdMatches:false,inferenceCalls:0,databaseWrites:0},409);
  return json({voiceConfigured:true,voiceIdMatches:true,inferenceCalls:0,databaseWrites:0});
 }catch{return json({error:'configuration_check_failed'},503)}
});
