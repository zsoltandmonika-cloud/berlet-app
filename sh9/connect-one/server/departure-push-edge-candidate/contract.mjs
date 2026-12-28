// Edge-safe receiver for the independent signed departure payload.
const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const exact=(x,keys)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).sort().join(',')===keys.slice().sort().join(',');
const hex=s=>typeof s==='string'&&/^[a-f0-9]{64}$/.test(s)?Uint8Array.from(s.match(/../g),x=>parseInt(x,16)):null;
const bytes=s=>new TextEncoder().encode(s);
export async function verifyRequest(raw,signature,secret,now){
 if(typeof raw!=='string'||bytes(raw).length>2048||!hex(signature)||!hex(secret))return null;
 try{
  const key=await crypto.subtle.importKey('raw',hex(secret),{name:'HMAC',hash:'SHA-256'},false,['verify']);
  if(!await crypto.subtle.verify('HMAC',key,hex(signature),bytes(raw)))return null;
  const r=JSON.parse(raw),p=r.payload;
  if(!exact(r,['ownerId','sessionId','profile','deviceId','issuedAt','payload'])||!['ownerId','sessionId','deviceId'].every(k=>uuid.test(r[k]??''))||!['z','m'].includes(r.profile)||!Number.isSafeInteger(r.issuedAt)||Math.abs(r.issuedAt-now)>30000)return null;
  if(!(exact(p,['kind','eventId','expiresAt'])||exact(p,['kind','eventId','expiresAt','silent'])&&p.silent===true)||p.kind!=='sho-connect-one-departure-v1'||!uuid.test(p.eventId??'')||!Number.isSafeInteger(p.expiresAt)||p.expiresAt<=now||p.expiresAt>now+60000)return null;
  return r;
 }catch{return null}
}
export function validPushEndpoint(value){
 if(typeof value!=='string'||value.length<60||value.length>1800)return false;
 try{const u=new URL(value),host=u.hostname.toLowerCase();return u.protocol==='https:'&&!u.username&&!u.password&&!u.port&&!u.hash&&(host==='fcm.googleapis.com'||host==='fcm-xm.googleapis.com'||host==='updates.push.services.mozilla.com'||host.endsWith('.push.services.mozilla.com')||host==='web.push.apple.com'||host==='webpush.push.apple.com'||host.endsWith('.push.apple.com')||host.endsWith('.notify.windows.com')||host.endsWith('.wns.windows.com'))}catch{return false}
}
const bindingMatches=(r,d)=>d&&d.id===r.deviceId&&d.user_id===r.ownerId&&d.profile_key===(r.profile==='z'?'zsolt':'monika')&&d.enabled===true&&Boolean(d.last_test_at)&&validPushEndpoint(d.endpoint)&&typeof d.p256dh==='string'&&typeof d.auth_secret==='string';
export async function dispatchVerifiedDeparturePush({raw,signature,secret,authorizeSessionDevice,findDevice,claim,deliver,clock=Date.now}){
 const r=await verifyRequest(raw,signature,secret,clock());if(!r)return {status:401,accepted:false};
 const valid=async()=>await authorizeSessionDevice(r)===true;
 if(!await valid())return {status:403,accepted:false};
 const device=await findDevice(r);if(!bindingMatches(r,device))return {status:403,accepted:false};
 if(!await claim(r.payload.eventId))return {status:409,accepted:false};
 if(!await valid())return {status:403,accepted:false};
 const current=await findDevice(r);
 if(!bindingMatches(r,current)||current.endpoint!==device.endpoint||current.p256dh!==device.p256dh||current.auth_secret!==device.auth_secret)return {status:403,accepted:false};
 if(r.payload.expiresAt<=clock())return {status:410,accepted:false};
 // Profile is derived from the verified envelope, never from arbitrary caller text.
 const payload={...r.payload,profile:r.profile};
 try{return {status:200,accepted:await deliver(current,payload)===true}}catch{return {status:502,accepted:false}}
}
