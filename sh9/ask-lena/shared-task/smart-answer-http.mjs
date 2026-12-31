// Review-only Oracle HTTP route. Mount alongside the existing Connect One
// handler, not as a separate server. No activation or credentials by default.
import {REVIEWED_STANDARD,REVIEWED_CONSENT} from '../../connect-one/reviewed-standard-privacy.mjs';
import {checkResponse} from '../../connect-one/mail-assisted-reply-v1.mjs';
const path='/connect-one/v1/smart-answer';
const maxBytes=65536;
const statuses=Object.freeze({busy:409,denied:403,unavailable:503,cancelled:499,invalid_request:400,invalid_response:502,terminal_unverified:503,coordinator_unknown:503});
const exact=(x,keys)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
async function readBody(req){
 if(!/^application\/json(?:\s*;|$)/i.test(req.headers.get('content-type')??''))throw Error('invalid');
 const len=req.headers.get('content-length');
 if(len!==null&&(!/^\d+$/.test(len)||Number(len)>maxBytes))throw Error('invalid');
 const reader=req.body?.getReader();if(!reader)throw Error('invalid');
 const chunks=[];let total=0;
 try{while(true){const {done,value}=await reader.read();if(done)break;total+=value.byteLength;if(total>maxBytes){await reader.cancel();throw Error('invalid')}chunks.push(value)}}
 finally{reader.releaseLock()}
 const bytes=new Uint8Array(total);let at=0;for(const x of chunks){bytes.set(x,at);at+=x.byteLength}
 return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));
}
export function createSmartAnswerHttp({enabled=false,allowedOrigin,rateLimit,answer,existingHandler,privacyMode='zero_data_retention'}={}){
 const origin=new URL(allowedOrigin);
 if(origin.protocol!=='https:'||origin.origin!==allowedOrigin||typeof rateLimit!=='function'||typeof existingHandler!=='function')throw Error('invalid_http_config');
 return async req=>{
  const u=new URL(req.url);
  if(u.pathname!==path)return existingHandler(req);
  const allowed=req.headers.get('origin')===allowedOrigin;
  const headers={'Cache-Control':'no-store, private','Pragma':'no-cache','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','Vary':'Origin'};
  if(allowed)Object.assign(headers,{'Access-Control-Allow-Origin':allowedOrigin,'Access-Control-Allow-Methods':'POST, OPTIONS','Access-Control-Allow-Headers':'Authorization, Content-Type'});
  const reply=(status,data)=>Response.json(data,{status,headers});
  const no=(status,code)=>reply(status,{ok:false,code});
  if(u.search)return no(404,'unavailable');
  if(!allowed)return no(403,'denied');
  if(req.method==='OPTIONS')return new Response(null,{status:204,headers});
  if(req.method!=='POST')return no(405,'invalid_request');
  if(enabled!==true||typeof answer!=='function')return no(503,'unavailable');
  const auth=req.headers.get('authorization')??'';
  if(!/^Bearer [A-Za-z0-9_.-]{1,16384}$/.test(auth))return no(401,'denied');
  const session={accessToken:auth.slice(7)};
  try{
   if(await rateLimit({session,operation:'smart-answer'})!==true)return no(429,'denied');
   let body;try{body=await readBody(req)}catch{return no(400,'invalid_request')}
   if(!exact(body,privacyMode===REVIEWED_STANDARD?['profile','selection','request','deadline','privacyConsent']:['profile','selection','request','deadline'])||privacyMode===REVIEWED_STANDARD&&body.privacyConsent!==REVIEWED_CONSENT||!['z','m'].includes(body.profile)||body.selection?.profile!==body.profile||
     !Number.isSafeInteger(body.deadline)||body.deadline<=Date.now()||body.deadline>Date.now()+15000)return no(400,'invalid_request');
   if(req.signal.aborted)return no(499,'cancelled');
   const result=await answer({session,body:{selection:body.selection,request:body.request,deadline:body.deadline,...(privacyMode===REVIEWED_STANDARD?{privacyConsent:body.privacyConsent}:{})},signal:req.signal});
   if(req.signal.aborted)return no(499,'cancelled');
   if(result?.ok!==true){const code=Object.hasOwn(statuses,result?.code)?result.code:'unavailable';return no(statuses[code],code)}
   if(Date.now()>=body.deadline)return no(499,'cancelled');
   try{checkResponse(result.response,body.request)}catch{return no(502,'invalid_response')}
   return reply(200,{ok:true,response:result.response});
  }catch{return no(503,'unavailable')}
 };
}
