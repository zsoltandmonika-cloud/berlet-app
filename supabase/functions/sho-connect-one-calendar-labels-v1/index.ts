import {createClient} from "npm:@supabase/supabase-js@2.57.2";
import {
  hashWidgetSecret,
  projectWidgetCalendarLabels,
  validWidgetSecret,
  validateWidgetCalendarLabelsRequest
} from "./contract.mjs";

function response(status:number,body:Record<string,unknown>={ok:false}){
  return new Response(JSON.stringify(body),{
    status,
    headers:{"Content-Type":"application/json","Cache-Control":"no-store","Vary":"Authorization"}
  });
}

async function readBody(req:Request):Promise<string>{
  const length=Number(req.headers.get("content-length")||"0");
  if(length>1024)throw Error("body_too_large");
  const reader=req.body?.getReader();
  if(!reader)throw Error("body_missing");
  const chunks:Uint8Array[]=[];let total=0;
  try{
    while(true){
      const {done,value}=await reader.read();
      if(done)break;
      total+=value.byteLength;
      if(total>1024){await reader.cancel();throw Error("body_too_large")}
      chunks.push(value);
    }
  }finally{reader.releaseLock()}
  const bytes=new Uint8Array(total);let offset=0;
  for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.length}
  return new TextDecoder("utf-8",{fatal:true}).decode(bytes);
}

function adminClient(){
  const url=Deno.env.get("SUPABASE_URL")||"";
  let key=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")||"";
  const modern=Deno.env.get("SUPABASE_SECRET_KEYS");
  if(modern){try{key=JSON.parse(modern).default||key}catch{}}
  if(!url||!key)throw Error("unavailable");
  return createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
}

async function main(req:Request){
  if(req.method!=="POST"||req.headers.has("origin"))return response(403);
  const authorization=req.headers.get("authorization")||"";
  const secret=authorization.startsWith("Bearer ")?authorization.slice(7):"";
  if(!validWidgetSecret(secret))return response(401);
  let input;
  try{input=validateWidgetCalendarLabelsRequest(JSON.parse(await readBody(req)))}catch{return response(400)}
  const db=adminClient();
  const {data,error}=await db.rpc("sho_connect_one_widget_calendar_labels_v1",{
    p_profile:input.profile,
    p_key_hash:await hashWidgetSecret(secret),
    p_show_titles:input.showTitles,
    p_show_details:input.showDetails
  });
  if(error||!data||typeof data!=="object")return response(503);
  if(data.authorized!==true)return response(403);
  let rows;
  try{rows=projectWidgetCalendarLabels(data.rows,input.profile)}catch{return response(503)}
  return response(200,{profile:input.profile,rows});
}

Deno.serve(async req=>{
  try{return await main(req)}catch{return response(503)}
});
