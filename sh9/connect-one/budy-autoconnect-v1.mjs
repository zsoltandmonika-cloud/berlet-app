// BUDY AutoConnect: browser starts an authenticated, device-bound request.
// Only a correlation ID crosses the Android intent boundary; no pairing
// grant, bearer, FCM token or native proof is placed in a URL or clipboard.
const API='https://sho-connect-one.duckdns.org/connect-one/v1/budy-native-pair';
const ID=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i,HASH=/^[a-f0-9]{64}$/,SECRET=/^[A-Za-z0-9_-]{43}$/;
const shape=(x,keys)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).sort().join(',')===keys;
const str=(v,pattern)=>typeof v==='string'&&pattern.test(v);
const profileOk=p=>p==='z'||p==='m';
const validSession=s=>s&&str(s.ownerId,ID)&&str(s.sessionId,ID)&&typeof s.accessToken==='string'&&s.accessToken.length<=16384&&/^[-A-Za-z0-9_]+\.[-A-Za-z0-9_]+\.[-A-Za-z0-9_]+$/.test(s.accessToken);
export function budyIntent(requestId,insideNative=false){
 if(!str(requestId,ID))throw Error('invalid_notification_binding');
 const id=encodeURIComponent(requestId.toLowerCase());
 return insideNative?'healthhubconnect://budy-autoconnect?request='+id:
  'intent://budy-autoconnect?request='+id+'#Intent;scheme=healthhubconnect;package=hu.zsoltmonika.healthhubbridge;end';
}
export async function budyAutoEligibility({profile,getSession,nav=globalThis.navigator,notification=globalThis.Notification}){
 if(!profileOk(profile)||notification?.permission!=='granted')throw Error('notification_device_unavailable');
 const [session,reg]=await Promise.all([getSession(profile),nav.serviceWorker?.getRegistration('/berlet-app/sh9/')]);
 const sub=await reg?.pushManager?.getSubscription(),endpoint=sub?.endpoint;
 if(!validSession(session)||typeof endpoint!=='string'||endpoint.length<60||endpoint.length>1800)throw Error('notification_device_unavailable');
 return Object.freeze({profile,session,endpoint});
}
async function post(body,session,{fetcher=globalThis.fetch,keepalive=false,signal}={}){
 if(!validSession(session)||signal?.aborted)throw Error('authentication_required');
 const r=await fetcher(API,{method:'POST',headers:{Authorization:'Bearer '+session.accessToken,'Content-Type':'application/json',Accept:'application/json'},body:JSON.stringify(body),credentials:'omit',cache:'no-store',redirect:'error',keepalive,signal});
 if(!r.ok||signal?.aborted)throw Error(r.status===401||r.status===403?'authentication_required':'notification_device_unavailable');
 return r.json();
}
// Called synchronously from the one user tap. Start keepalive POST before the
// package-targeted navigation, so the browser retains its activation gesture.
// The native authenticated claimant tolerates the short request arrival race.
export function beginBudyAutoConnect({eligibility,currentProfile,insideNative=false,navigate,randomId=()=>crypto.randomUUID(),fetcher=globalThis.fetch}){
 if(!eligibility||!validSession(eligibility.session)||eligibility.profile!==currentProfile()||!profileOk(eligibility.profile)||typeof eligibility.endpoint!=='string'||eligibility.endpoint.length<60||eligibility.endpoint.length>1800||typeof navigate!=='function')throw Error('notification_device_unavailable');
 const requestId=randomId(),uri=budyIntent(requestId,insideNative);
 const sent=post({profile:eligibility.profile,action:'auto-prepare',endpoint:eligibility.endpoint,requestId},eligibility.session,{fetcher,keepalive:true});
 // Attach rejection handler even if the native app takes foreground immediately.
 const result=sent.then(r=>{if(!shape(r,'prepared')||r.prepared!==true)throw Error('invalid_live_response');return {prepared:true}});
 try{navigate(uri)}catch(e){result.catch(()=>{});throw e}
 return result;
}
export function projectBudyAutoOffer(value,profile){
 if(!shape(value,'existingKeyHash,keyHash,profile,proofHash,requestId')||!profileOk(profile)||value.profile!==profile||!str(value.requestId,ID)||!str(value.keyHash,HASH)||!str(value.proofHash,HASH)||value.keyHash===value.proofHash||value.existingKeyHash!==null&&!str(value.existingKeyHash,HASH))return null;
 return Object.freeze({...value});
}
export function projectBudyAutoClaim(r){
 if(shape(r,'state')&&['paired','pending'].includes(r.state))return Object.freeze({state:r.state});
 if(shape(r,'code,expiresIn,state')&&r.state==='grant'&&str(r.code,SECRET)&&r.expiresIn===120)return Object.freeze({state:'grant',code:r.code,expiresIn:120});
 throw Error('invalid_live_response');
}
export async function claimBudyAutoConnect({offer,session,signal,fetcher=globalThis.fetch}){
 const o=projectBudyAutoOffer(offer,offer?.profile);if(!o)throw Error('invalid_notification_binding');
 return projectBudyAutoClaim(await post({...o,action:'auto-claim'},session,{fetcher,signal}));
}
