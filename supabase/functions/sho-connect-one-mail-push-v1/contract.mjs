// Shared, server-only signed mail push contract. No caller-supplied notification text.
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const exact=(v,keys)=>v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).sort().join(',')===keys.slice().sort().join(',');
const hex=s=>typeof s==='string'&&/^[a-f0-9]{64}$/.test(s)?Uint8Array.from(s.match(/../g),x=>parseInt(x,16)):null;
const bytes=s=>new TextEncoder().encode(s);
export function validateMailPushRequest(value,now=Date.now()){
 if(!exact(value,['ownerId','profile','deviceId','issuedAt','payload'])||!uuid.test(value.ownerId??'')||!uuid.test(value.deviceId??'')||!['z','m'].includes(value.profile)||!Number.isSafeInteger(value.issuedAt)||Math.abs(value.issuedAt-now)>30000)throw Error('invalid_push_request');
 const p=value.payload;
 if(!exact(p,['kind','eventId','expiresAt','silent','vibration'])||p.kind!=='sho-connect-one-mail-v1'||!uuid.test(p.eventId??'')||!Number.isSafeInteger(p.expiresAt)||p.expiresAt<=now||p.expiresAt>now+60000||typeof p.silent!=='boolean'||typeof p.vibration!=='boolean'||p.silent&&p.vibration)throw Error('invalid_push_request');
 return {ownerId:value.ownerId,profile:value.profile,deviceId:value.deviceId,issuedAt:value.issuedAt,payload:{kind:p.kind,eventId:p.eventId,expiresAt:p.expiresAt,silent:p.silent,vibration:p.vibration}};
}
async function key(secret,usage){
 const raw=hex(secret);if(!raw)throw Error('invalid_push_secret');
 return crypto.subtle.importKey('raw',raw,{name:'HMAC',hash:'SHA-256'},false,[usage]);
}
export async function signMailPush(raw,secret){
 const sig=await crypto.subtle.sign('HMAC',await key(secret,'sign'),bytes(raw));
 return Array.from(new Uint8Array(sig),b=>b.toString(16).padStart(2,'0')).join('');
}
export async function verifyMailPush(raw,signature,secret){
 if(typeof raw!=='string'||bytes(raw).length>4096||!hex(signature))return false;
 try{return await crypto.subtle.verify('HMAC',await key(secret,'verify'),hex(signature),bytes(raw))}catch{return false}
}
export function validPushEndpoint(value){
 if(typeof value!=='string'||value.length<60||value.length>1800)return false;
 try{
  const u=new URL(value),host=u.hostname.toLowerCase();
  return u.protocol==='https:'&&!u.username&&!u.password&&!u.port&&!u.hash&&(host==='fcm.googleapis.com'||host==='fcm-xm.googleapis.com'||host==='updates.push.services.mozilla.com'||host.endsWith('.push.services.mozilla.com')||host==='web.push.apple.com'||host==='webpush.push.apple.com'||host.endsWith('.push.apple.com')||host.endsWith('.notify.windows.com')||host.endsWith('.wns.windows.com'));
 }catch{return false}
}
export async function dispatchVerifiedMailPush({raw,signature,secret,findDevice,claim,deliver,clock=Date.now}){
 if(!await verifyMailPush(raw,signature,secret))return {status:401,accepted:false};
 let req;try{req=validateMailPushRequest(JSON.parse(raw),clock())}catch{return {status:400,accepted:false}}
 const d=await findDevice(req);
 if(!d||d.id!==req.deviceId||d.user_id!==req.ownerId||d.profile_key!==(req.profile==='z'?'zsolt':'monika')||d.enabled!==true||!d.last_test_at||!validPushEndpoint(d.endpoint))return {status:403,accepted:false};
 if(!await claim(req.payload.eventId))return {status:409,accepted:false};
 if(req.payload.expiresAt<=clock())return {status:410,accepted:false};
 try{return {status:200,accepted:await deliver(d,req.payload)===true}}catch{return {status:502,accepted:false}}
}
