// Private OTA transport candidate. No public assets, no widget bearer reuse.
import {createHash,randomBytes,timingSafeEqual} from 'node:crypto';
const PREFIX='/connect-one/v1/private-ota-';
const HASH=/^[a-f0-9]{64}$/;
const SECRET=/^[A-Za-z0-9_-]{43}$/;
const UUID=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const MAX=120*1024*1024;
const hash=value=>createHash('sha256').update(value).digest('hex');
const validProfile=p=>p==='z'||p==='m';
const validSecret=s=>typeof s==='string'&&SECRET.test(s)&&Buffer.from(s,'base64url').length===32&&Buffer.from(s,'base64url').toString('base64url')===s;
const sameHash=(a,b)=>typeof a==='string'&&HASH.test(a)&&typeof b==='string'&&HASH.test(b)&&timingSafeEqual(Buffer.from(a,'hex'),Buffer.from(b,'hex'));
function projectRelease(release){
 if(!release||release.applicationId!=='hu.zsoltmonika.healthhubbridge'||typeof release.version!=='string'||!/^\d+\.\d+\.\d+$/.test(release.version)||!Number.isSafeInteger(release.versionCode)||release.versionCode<=75||typeof release.sha256!=='string'||!HASH.test(release.sha256)||!Buffer.isBuffer(release.bytes)||release.bytes.length<10000||release.bytes.length>MAX)throw Error('invalid_private_ota_release');
 const bytes=Buffer.from(release.bytes);
 if(!sameHash(hash(bytes),release.sha256))throw Error('invalid_private_ota_digest');
 if(!Array.isArray(release.grants)||release.grants.length<1||release.grants.length>8||release.grants.some(g=>!g||!UUID.test(g.ownerId??'')||!validProfile(g.profile)))throw Error('invalid_private_ota_grant');
 return {bytes,grants:release.grants.map(g=>Object.freeze({ownerId:g.ownerId,profile:g.profile})),meta:Object.freeze({applicationId:release.applicationId,version:release.version,versionCode:release.versionCode,sha256:release.sha256,size:bytes.length})};
}
async function smallBody(request){
 if(!/^application\/json(?:\s*;|$)/i.test(request.headers.get('content-type')??''))throw Error('invalid_body');
 const len=request.headers.get('content-length');if(len!==null&&(!/^\d+$/.test(len)||Number(len)>1024))throw Error('invalid_body');
 const reader=request.body?.getReader();if(!reader)throw Error('invalid_body');
 const chunks=[];let total=0;
 try{while(true){const {done,value}=await reader.read();if(done)break;total+=value.byteLength;if(total>1024){await reader.cancel();throw Error('invalid_body')}chunks.push(Buffer.from(value))}}finally{reader.releaseLock()}
 const b=JSON.parse(Buffer.concat(chunks).toString('utf8'));if(!b||typeof b!=='object'||Array.isArray(b))throw Error('invalid_body');return b;
}
const fields=(b,names)=>Object.keys(b).length===names.length&&Object.keys(b).every(k=>names.includes(k));
// Ticket is bound to the hash of a fresh native-only proof, exact APK, profile,
// owner and active session. Only hashes and authorization identifiers retained.
// Native obtains its proof locally; browser never sees it. One-use, short TTL.
// Server-side owner allowlist is separate from ordinary profile access.
// Disabled unless an explicitly approved private file/config is supplied.
export function mountPrivateOta({existingHandler,allowedOrigin,authorizeProfile,recheckGrant,rateLimit,release=null,clock=Date.now,random=()=>randomBytes(32).toString('base64url')}){
 if(typeof existingHandler!=='function')throw Error('invalid_private_ota_handler');
 if(!release)return existingHandler;
 if(new URL(allowedOrigin).origin!==allowedOrigin||!allowedOrigin.startsWith('https://')||[authorizeProfile,recheckGrant,rateLimit].some(f=>typeof f!=='function'))throw Error('invalid_private_ota_config');
 const {bytes,meta,grants}=projectRelease(release);
 const tickets=new Map(),TTL=60000,MAX_TICKETS=16;
 let windowStart=-Infinity,requests=0;
 const permitted=(owner,profile)=>grants.some(g=>g.ownerId===owner&&g.profile===profile);
 return async request=>{
  const u=new URL(request.url);
  if(!u.pathname.startsWith(PREFIX))return existingHandler(request);
  const headers={'Cache-Control':'no-store, private','Pragma':'no-cache','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','Vary':'Origin'};
  const supplied=request.headers.get('origin');
  if(supplied===allowedOrigin)Object.assign(headers,{'Access-Control-Allow-Origin':allowedOrigin,'Access-Control-Allow-Methods':'POST, OPTIONS','Access-Control-Allow-Headers':'Authorization, Content-Type'});
  const reply=(status,data)=>new Response(JSON.stringify(data),{status,headers:{...headers,'Content-Type':'application/json; charset=utf-8'}});
  const issue=u.pathname===PREFIX+'ticket',download=u.pathname===PREFIX+'download';
  if(u.search||u.hash||!issue&&!download)return reply(404,{error:'not_found'});
  if(supplied!==allowedOrigin)return reply(403,{error:'origin_denied'});
  if(request.method==='OPTIONS')return new Response(null,{status:204,headers});
  if(request.method!=='POST')return reply(405,{error:'method_not_allowed'});
  const now=clock();
  if(now-windowStart>=60000){windowStart=now;requests=0}
  if(++requests>120)return reply(429,{error:'rate_limited'});
  for(const [key,value] of tickets)if(value.expiresAt<=now)tickets.delete(key);
  if(request.signal?.aborted)return reply(400,{error:'invalid_request'});
  try{
   if(issue){
    const auth=request.headers.get('authorization')??'';
    if(!/^Bearer [A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(auth)||auth.length>16391)return reply(401,{error:'authentication_required'});
    const b=await smallBody(request);
    if(!fields(b,['profile','proofHash','installedCode'])||!validProfile(b.profile)||typeof b.proofHash!=='string'||!HASH.test(b.proofHash)||!Number.isSafeInteger(b.installedCode)||b.installedCode<75||b.installedCode>=meta.versionCode)return reply(400,{error:'invalid_body'});
    const session={accessToken:auth.slice(7)};
    if(await rateLimit({session,operation:'private-ota-ticket'})!==true)return reply(429,{error:'rate_limited'});
    const a=await authorizeProfile(session,b.profile);
    if(!a||!UUID.test(a.id??'')||!UUID.test(a.sessionId??'')||!permitted(a.id,b.profile)||request.signal?.aborted)return reply(403,{error:'not_authorized'});
    if(tickets.size>=MAX_TICKETS)return reply(429,{error:'rate_limited'});
    const code=random();if(!validSecret(code)||tickets.has(hash(code)))throw Error('invalid_ticket');
    const expiresAt=clock()+TTL;
    tickets.set(hash(code),{ownerId:a.id,sessionId:a.sessionId,profile:b.profile,proofHash:b.proofHash,expiresAt});
    return reply(200,{...meta,ticket:code,expiresAt});
   }
   if(request.headers.has('authorization'))return reply(400,{error:'invalid_body'});
   const b=await smallBody(request);
   if(!fields(b,['ticket','proof','profile','sha256','versionCode'])||!validSecret(b.ticket)||!validSecret(b.proof)||!validProfile(b.profile)||!sameHash(b.sha256,meta.sha256)||b.versionCode!==meta.versionCode)return reply(400,{error:'invalid_body'});
   const key=hash(b.ticket),grant=tickets.get(key);
   if(!grant||grant.expiresAt<=clock()||grant.profile!==b.profile||!sameHash(hash(b.proof),grant.proofHash))return reply(403,{error:'not_authorized'});
   // Consume synchronously before await to prevent concurrent replay.
   tickets.delete(key);
   if(!permitted(grant.ownerId,grant.profile)||await recheckGrant({ownerId:grant.ownerId,sessionId:grant.sessionId,profile:grant.profile})!==true||grant.expiresAt<=clock()||request.signal?.aborted)return reply(403,{error:'not_authorized'});
   // No redirects, no public object URL, no disk path or credentials in response.
   return new Response(bytes,{status:200,headers:{...headers,'Content-Type':'application/vnd.android.package-archive','Content-Length':String(bytes.length),'Content-Disposition':'attachment; filename="HH-One-private.apk"'}});
  }catch{return reply(400,{error:'invalid_request'})}
 };
}
