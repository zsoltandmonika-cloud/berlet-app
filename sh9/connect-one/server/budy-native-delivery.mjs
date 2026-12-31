// Candidate FCM HTTP v1 adapter. No Firebase credentials, registration or live sender.
// Inject a short-lived access token from the private runtime and a VERIFIED device route.
const UUID=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const validToken=t=>typeof t==='string'&&t.length>=32&&t.length<=4096&&/^[A-Za-z0-9_:\-]+$/.test(t);
export function nativeMailData(payload,now=Date.now()){
 if(!payload||Object.keys(payload).sort().join(',')!=='eventId,expiresAt,kind,silent,vibration'||payload.kind!=='sho-connect-one-mail-v1'||typeof payload.eventId!=='string'||!UUID.test(payload.eventId)||!Number.isSafeInteger(payload.expiresAt)||payload.expiresAt<=now||payload.expiresAt>now+60000||typeof payload.silent!=='boolean'||typeof payload.vibration!=='boolean'||payload.silent&&payload.vibration)return null;
 return {kind:payload.kind,eventId:payload.eventId.toLowerCase(),expiresAt:String(payload.expiresAt),silent:String(payload.silent),vibration:String(payload.vibration)};
}
export function nativeTestData(payload,now=Date.now()){
 if(!payload||Object.keys(payload).sort().join(',')!=='expiresAt,kind,testId'||payload.kind!=='sho-budy-pair-test-v1'||typeof payload.testId!=='string'||!UUID.test(payload.testId)||!Number.isSafeInteger(payload.expiresAt)||payload.expiresAt<=now||payload.expiresAt>now+60000)return null;
 return {kind:payload.kind,testId:payload.testId.toLowerCase(),expiresAt:String(payload.expiresAt)};
}
export function createBudyFcmSender({projectId,getAccessToken,fetcher=globalThis.fetch,clock=Date.now,testMode=false}={}){
 if(typeof projectId!=='string'||!/^[a-z][a-z0-9-]{4,29}$/.test(projectId)||typeof getAccessToken!=='function'||typeof fetcher!=='function')throw Error('invalid_native_push_config');
 const url='https://fcm.googleapis.com/v1/projects/'+projectId+'/messages:send';
 return async ({token,payload,signal})=>{
  if(!validToken(token)||signal?.aborted)return {status:'not_attempted'};
  let bearer;
  try{bearer=await getAccessToken({signal})}catch{return {status:'not_attempted'}}
  const now=clock(),data=testMode?nativeTestData(payload,now):nativeMailData(payload,now);
  if(!data||typeof bearer!=='string'||!/^[-A-Za-z0-9_.~+/=]{1,8192}$/.test(bearer)||signal?.aborted)return {status:'not_attempted'};
  const ttl=Math.floor((payload.expiresAt-now)/1000);
  try{
   const response=await fetcher(url,{method:'POST',headers:{Authorization:'Bearer '+bearer,'Content-Type':'application/json'},body:JSON.stringify({message:{token,data,android:{priority:payload.silent?'NORMAL':'HIGH',ttl:ttl+'s'}}}),redirect:'error',cache:'no-store',credentials:'omit',signal:signal?AbortSignal.any([signal,AbortSignal.timeout(10000)]):AbortSignal.timeout(10000)});
   if(response.ok){const result=await response.json();return typeof result?.name==='string'&&result.name.startsWith('projects/'+projectId+'/messages/')?{status:'accepted'}:{status:'unknown'}}
   // Only a definitive rejection may fall back to Web Push. Never retry an
   // ambiguous transport result; doing so could ring both notification routes.
   if([400,401,403,404,429].includes(response.status)){
    if(response.status===404){let error;try{error=await response.json()}catch{};return {status:'rejected',unregistered:error?.error?.details?.some(x=>x?.errorCode==='UNREGISTERED')===true}}
    return {status:'rejected'};
   }
   return {status:'unknown'};
  }catch{return {status:'unknown'}}
 };
}
// readRoute must verify profile/session/device, active account, selected Budy
// account, current registration consent and a persisted exact-message mapping.
// No local preference or FCM token alone proves authorization.
export function createBudyDeliveryRouter({sendWeb,sendNative,readRoute,disableRejectedRoute,clock=Date.now}={}){
 if(typeof sendWeb!=='function')throw Error('invalid_notification_runtime');
 return async input=>{
  const {binding,payload,signal}=input;
  if(signal?.aborted)return {accepted:false};
  if(typeof sendNative!=='function'||typeof readRoute!=='function')return sendWeb(input);
  let route;
  try{route=await readRoute({binding,eventId:payload.eventId,signal})}catch{}
  if(signal?.aborted)return {accepted:false};
  if(!route||route.authorized!==true||route.exclusive!==true||route.ownerId!==binding.ownerId||route.sessionId!==binding.sessionId||route.profile!==binding.profile||route.connectionId!==binding.connectionId||route.deviceId!==binding.deviceId||route.eventId!==payload.eventId||!validToken(route.token)||typeof route.sound!=='boolean'||!nativeMailData(payload,clock()))return sendWeb(input);
  const nativePayload={...payload,silent:payload.silent||!route.sound,vibration:payload.vibration&&route.sound&&!payload.silent};
  let outcome;
  try{outcome=await sendNative({token:route.token,payload:nativePayload,signal})}catch{return {accepted:false}}
  if(outcome?.status==='accepted')return {accepted:true};
  // Only definite token invalidation can disable the exact matching lease.
  // Failure to persist the downgrade must not suppress the ordinary fallback.
  if(outcome?.status==='rejected'&&outcome.unregistered===true&&typeof disableRejectedRoute==='function'){
   try{await disableRejectedRoute({route})}catch{}
  }
  if(!signal?.aborted&&['not_attempted','rejected'].includes(outcome?.status))return sendWeb(input);
  return {accepted:false};
 };
}
