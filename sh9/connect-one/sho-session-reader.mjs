// Reuse the existing Family Guard session; never create credentials or persist tokens here.
// The server remains the authorization authority. Client checks only prevent stale-session use.
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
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
export function createExistingShoSessionReader({client,currentProfile,decodePayload}){
 if(typeof client?.auth?.getSession!=='function'||typeof client?.auth?.getUser!=='function'||typeof currentProfile!=='function'||typeof decodePayload!=='function')throw Error('invalid_session_reader');
 return async profile=>{
  if(!['m','z'].includes(profile)||currentProfile()!==profile)return null;
  let refreshAttempts=0;
  const refresh=async()=>{
   if(refreshAttempts>=2||typeof client.auth.refreshSession!=='function')return null;
   refreshAttempts++;
   try{
    const result=await client.auth.refreshSession();
    return result?.error?null:result?.data?.session??null;
   }catch{return null}
  };
  try{
   const stored=await client.auth.getSession();
   let session=!stored?.error?stored?.data?.session??null:null;
   if(!session?.access_token)session=await refresh();
   let projected=projectSession(session,profile,currentProfile,decodePayload);
   // A stale or partially restored local session gets one bounded refresh attempt.
   if(!projected&&refreshAttempts===0){
    const renewed=await refresh();
    if(renewed?.access_token){session=renewed;projected=projectSession(session,profile,currentProfile,decodePayload)}
   }
   if(!projected||currentProfile()!==profile)return null;
   // Refresh just before expiry; otherwise keep the existing token untouched.
   const exp=Number(projected.claims.exp);
   if(Number.isFinite(exp)&&exp<=Math.floor(Date.now()/1000)+20){
    const renewed=await refresh();
    const next=projectSession(renewed,profile,currentProfile,decodePayload);
    if(next){session=renewed;projected=next}
   }
   if(currentProfile()!==profile)return null;
   let verified=await client.auth.getUser(projected.token);
   // Only an actual authentication failure triggers another refresh, never a generic
   // network/permission failure. The refreshed token is verified again with Supabase.
   if(verified?.error&&expiredAuthError(verified.error)){
    const renewed=await refresh();
    const next=projectSession(renewed,profile,currentProfile,decodePayload);
    if(next&&currentProfile()===profile){
     session=renewed;projected=next;
     verified=await client.auth.getUser(projected.token);
    }
   }
   if(verified?.error||verified?.data?.user?.id!==projected.claims.sub||currentProfile()!==profile)return null;
   return {accessToken:projected.token,ownerId:projected.claims.sub,sessionId:projected.claims.session_id};
  }catch{return null}
 };
}
