// Reuse the existing Family Guard session; never create credentials or persist tokens here.
// The server remains the authorization authority. Client checks only prevent stale-session use.
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function errorMeta(error){
 const status=Number(error?.status??error?.statusCode);
 const raw=String(error?.code??error?.name??'');
 return {
  status:Number.isFinite(status)&&status>0?status:null,
  errorCode:/^[a-z0-9_.-]{1,48}$/i.test(raw)?raw:'unknown'
 };
}
function report(onDiagnostic,reason,error=null,details={}){
 try{onDiagnostic?.(Object.freeze({reason,...details,...(error?errorMeta(error):{})}))}catch{}
}
function expiredAuthError(error){
 const status=Number(error?.status??error?.statusCode);
 const code=String(error?.code??error?.name??'');
 return status===401||/jwt.*expired|token.*expired|invalid.*jwt|bad_jwt/i.test(code);
}
function projectSession(session,profile,currentProfile,decodePayload){
 const token=session?.access_token;
 if(typeof token!=='string')return null;
 let claims=null;
 try{claims=decodePayload(token)}catch{}
 if(!UUID.test(claims?.sub??'')||!UUID.test(claims?.session_id??''))return null;
 if(currentProfile()!==profile)return null;
 return {token,claims};
}
export function createExistingShoSessionReader({client,currentProfile,decodePayload,onDiagnostic}){
 if(typeof client?.auth?.getSession!=='function'||typeof client?.auth?.getUser!=='function'||typeof currentProfile!=='function'||typeof decodePayload!=='function')throw Error('invalid_session_reader');
 return async profile=>{
  if(!['m','z'].includes(profile)){report(onDiagnostic,'invalid_profile');return null}
  if(currentProfile()!==profile){report(onDiagnostic,'profile_changed');return null}
  let refreshAttempts=0,session=null;
  const refresh=async()=>{
   if(refreshAttempts>=2||!session?.refresh_token||typeof client.auth.refreshSession!=='function'){
    report(onDiagnostic,'refresh_unavailable');return null;
   }
   refreshAttempts++;
   try{
    const result=await client.auth.refreshSession();
    if(result?.error){report(onDiagnostic,'refresh_failed',result.error);return null}
    const renewed=result?.data?.session??null;
    if(!renewed){report(onDiagnostic,'refresh_empty');return null}
    report(onDiagnostic,'refresh_succeeded',null,{hasAccessToken:!!renewed.access_token,hasRefreshToken:!!renewed.refresh_token});
    return renewed;
   }catch(error){report(onDiagnostic,'refresh_failed',error);return null}
  };
  try{
   report(onDiagnostic,'checking');
   const stored=await client.auth.getSession();
   if(stored?.error){report(onDiagnostic,'session_read_failed',stored.error);return null}
   session=stored?.data?.session??null;
   if(!session){report(onDiagnostic,'no_saved_session');return null}
   report(onDiagnostic,'session_found',null,{hasAccessToken:!!session.access_token,hasRefreshToken:!!session.refresh_token});
   let projected=projectSession(session,profile,currentProfile,decodePayload);
   // Only a stored session with a refresh token can be refreshed. Never attempt
   // a blind refresh when this browser/WebView has no saved SHO session at all.
   if(!projected&&session.refresh_token){
    const renewed=await refresh();
    if(renewed){session=renewed;projected=projectSession(session,profile,currentProfile,decodePayload)}
   }
   if(!projected){
    if(refreshAttempts===0)report(onDiagnostic,'token_invalid');
    return null;
   }
   if(currentProfile()!==profile){report(onDiagnostic,'profile_changed');return null}
   const exp=Number(projected.claims.exp);
   if(Number.isFinite(exp)&&exp<=Math.floor(Date.now()/1000)+20){
    const renewed=await refresh();
    if(renewed){
     const next=projectSession(renewed,profile,currentProfile,decodePayload);
     if(next){session=renewed;projected=next}
     else{report(onDiagnostic,'token_invalid');return null}
    }
   }
   if(currentProfile()!==profile){report(onDiagnostic,'profile_changed');return null}
   let verified=await client.auth.getUser(projected.token);
   if(verified?.error&&expiredAuthError(verified.error)&&refreshAttempts<2){
    const renewed=await refresh();
    const next=projectSession(renewed,profile,currentProfile,decodePayload);
    if(next&&currentProfile()===profile){
     session=renewed;projected=next;
     verified=await client.auth.getUser(projected.token);
    }
   }
   if(verified?.error){report(onDiagnostic,'user_verification_failed',verified.error);return null}
   if(verified?.data?.user?.id!==projected.claims.sub){report(onDiagnostic,'user_mismatch');return null}
   if(currentProfile()!==profile){report(onDiagnostic,'profile_changed');return null}
   report(onDiagnostic,'session_verified');
   return {accessToken:projected.token,ownerId:projected.claims.sub,sessionId:projected.claims.session_id};
  }catch(error){report(onDiagnostic,'unexpected_error',error);return null}
 };
}
