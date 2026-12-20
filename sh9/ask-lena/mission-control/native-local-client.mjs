// Private, owner-local transport to the already installed Oracle Native V2 gateway.
// No HTTP URL, credential forwarding, public search, or paid fallback.
import { request } from 'node:http';
import { lstatSync, realpathSync } from 'node:fs';
import { dirname, isAbsolute } from 'node:path';

export const nativeSocket='/run/sho-native-gateway-v2/gateway.sock';
function verifySocket(path){
 if(process.platform==='win32'||!isAbsolute(path)||realpathSync(path)!==path)throw Error('NATIVE_SOCKET_UNVERIFIED');
 const s=lstatSync(path),d=lstatSync(dirname(path)),uid=process.getuid();
 if(!s.isSocket()||s.uid!==uid||(s.mode&0o777)!==0o600||!d.isDirectory()||d.uid!==uid||(d.mode&0o777)!==0o700)throw Error('NATIVE_SOCKET_UNVERIFIED');
}
function call(path,route,{method='GET',body,signal}={}){
 verifySocket(path);
 return new Promise((ok,no)=>{
  const req=request({socketPath:path,path:route,method,signal,headers:{accept:route==='/health'?'application/json':'application/x-ndjson',...(body?{'content-type':'application/json','content-length':Buffer.byteLength(body)}:{})},agent:false},ok);
  req.once('error',no);req.end(body);
 });
}
async function health(path,signal){
 const res=await call(path,'/health',{signal});
 try{
  if(res.statusCode!==200||!res.headers['content-type']?.startsWith('application/json'))throw Error('NATIVE_HEALTH_UNAVAILABLE');
  let size=0;const chunks=[];for await(const chunk of res){size+=chunk.length;if(size>8192)throw Error('NATIVE_HEALTH_LIMIT');chunks.push(chunk)}
  const h=JSON.parse(Buffer.concat(chunks).toString('utf8'));
  if(h.version!==2||h.status!=='ready'||h.externalFallback!==false||!Array.isArray(h.modes)||!h.modes.includes('text')||typeof h.busy!=='boolean')throw Error('NATIVE_HEALTH_UNVERIFIED');
  return {ready:true,busy:h.busy,version:2,externalFallback:false};
 }finally{res.destroy()}
}
export async function readNativeText(res,signal){
 if(res.statusCode!==200||!res.headers['content-type']?.startsWith('application/x-ndjson')){res.destroy();throw Error('NATIVE_STREAM_UNAVAILABLE')}
 const decoder=new TextDecoder('utf-8',{fatal:true});let buffer='',answer='',evidence=false,done=null,bytes=0;
 function line(raw){
  if(!raw.trim())return;
  if(done||raw.length>262144)throw Error('NATIVE_FRAME_INVALID');
  const v=JSON.parse(raw);
  if(v.type==='delta'&&!evidence&&typeof v.text==='string'){answer+=v.text;if(answer.length>65536)throw Error('NATIVE_ANSWER_LIMIT');return}
  if(v.type==='evidence'&&!evidence&&v.mode==='text'&&Array.isArray(v.sources)&&!v.sources.length&&Array.isArray(v.media)&&!v.media.length&&v.webCalls===0&&v.searchStatus==='not_requested'&&v.mediaStatus==='not_requested'){evidence=true;return}
  if(v.type==='done'&&evidence&&v.mode==='text'&&v.answerReady===true&&v.chars===answer.length&&answer.trim()&&v.searchStatus==='not_requested'&&v.mediaStatus==='not_requested'&&Number.isFinite(v.ttft_ms)&&v.ttft_ms>=0&&Number.isFinite(v.total_ms)&&v.total_ms>=v.ttft_ms){done={ttftMs:v.ttft_ms,totalMs:v.total_ms};return}
  throw Error('NATIVE_STREAM_INCOMPLETE');
 }
 try{
  for await(const chunk of res){signal?.throwIfAborted();bytes+=chunk.length;if(bytes>2097152)throw Error('NATIVE_STREAM_LIMIT');buffer+=decoder.decode(chunk,{stream:true});let n;while((n=buffer.indexOf('\n'))!==-1){line(buffer.slice(0,n));buffer=buffer.slice(n+1)}if(buffer.length>262144)throw Error('NATIVE_FRAME_LIMIT')}
  buffer+=decoder.decode();if(buffer.trim())line(buffer);
  if(!done)throw Error('NATIVE_STREAM_INCOMPLETE');
  return {text:answer,timing:done,engine:'native-v2-local',independentQA:false};
 }finally{res.destroy()}
}
// authorize is a trusted host-side entitlement, cost and scope decision, never a browser flag.
// A reachable socket alone is not proof of current plan eligibility or zero incremental cost.
export function createNativeLocalClient({socketPath=nativeSocket,authorize}={}){
 if(typeof authorize!=='function')throw Error('TRUSTED_NATIVE_AUTHORIZER_REQUIRED');
 return Object.freeze({
  async health(){return health(socketPath,AbortSignal.timeout(3000))},
  async reply({prompt,purpose,missionId,signal}={}){
   if(typeof prompt!=='string'||!prompt.trim()||Buffer.byteLength(prompt)>14500||!['mission-analysis','project-chat'].includes(purpose)||typeof missionId!=='string')throw Error('NATIVE_REQUEST_INVALID');
   const permission=await authorize({purpose,missionId});
   if(permission?.approved!==true||permission?.personalLocalRuntime!==true||permission?.planEntitlement!==true||permission?.zeroExtraCost!==true||!Number.isSafeInteger(permission.expiresAt)||permission.expiresAt<=Date.now())throw Error('NATIVE_AUTH_OR_COST_UNVERIFIED');
   const deadline=AbortSignal.timeout(95000),s=signal?AbortSignal.any([signal,deadline]):deadline;
   const h=await health(socketPath,s);if(h.busy)throw Error('NATIVE_BUSY');
   const res=await call(socketPath,'/v1/stream',{method:'POST',body:JSON.stringify({prompt,mode:'text',publicSearch:false}),signal:s});
   return readNativeText(res,s);
  }
 });
}
