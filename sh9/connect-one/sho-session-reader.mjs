// Use only the existing Family Guard auth client, never a service-role credential.
// Startup recovery is bounded. Mail/calendar operations retain strict session checks.
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function createExistingShoSessionReader({client,currentProfile,decodePayload,onFailure=()=>{},wait=()=>new Promise(resolve=>setTimeout(resolve,300))}){
 if(typeof client?.auth?.getSession!=='function'||typeof client?.auth?.getUser!=='function'||typeof currentProfile!=='function'||typeof decodePayload!=='function')throw Error('invalid_session_reader');
 const same=(a,b)=>a?.ownerId===b?.ownerId&&a?.sessionId===b?.sessionId;
 const active=p=>['m','z'].includes(p)&&currentProfile()===p;
 const failure=(code,scope=null)=>({code,scope});
 const revoked=e=>['session_not_found','user_not_found','user_banned','refresh_token_not_found','refresh_token_already_used'].includes(e?.code);
 async function verify(profile,session,expected=null){
  if(!active(profile))return failure('changed');
  const token=session?.access_token;
  if(typeof token!=='string')return failure('missing');
  const claims=decodePayload(token);
  if(!UUID.test(claims?.sub??'')||!UUID.test(claims?.session_id??''))return failure('invalid');
  const scope={ownerId:claims.sub,sessionId:claims.session_id};
  if(expected&&!same(expected,scope))return failure('changed');
  let result;
  try{result=await client.auth.getUser(token)}catch{return failure('temporary',scope)}
  if(!active(profile))return failure('changed');
  if(result.error){
   if(revoked(result.error))return failure('rejected',scope);
   if(Number.isFinite(claims.exp)&&claims.exp<=Date.now()/1000+60&&Number(result.error.status)===401)return failure('expired',scope);
   return failure(Number(result.error.status)===401||Number(result.error.status)===403?'rejected':'temporary',scope);
  }
  if(result.data?.user?.id!==claims.sub)return failure('changed');
  return {value:{accessToken:token,...scope},scope};
 }
 async function read(profile,expected=null){
  if(!active(profile))return failure('changed');
  try{
   const {data,error}=await client.auth.getSession();
   if(error)return failure(revoked(error)?'rejected':'temporary',expected);
   return await verify(profile,data?.session,expected);
  }catch{return failure('temporary',expected)}
 }
 return async(profile,{recover=false}={})=>{
  let result=await read(profile);
  if(result.value)return result.value;
  if(recover&&['missing','temporary','expired'].includes(result.code)&&active(profile)){
   const expected=result.scope;
   await wait();
   if(!active(profile))result=failure('changed');
   else result=await read(profile,expected);
   // Only renew an existing, expired session. Never import another browser's
   // credentials or accept a different owner/session during recovery.
   if(result.code==='expired'&&result.scope&&active(profile)&&typeof client.auth.refreshSession==='function'){
    const scope=result.scope;
    try{
     const refreshed=await client.auth.refreshSession();
     result=refreshed.error?failure(revoked(refreshed.error)?'rejected':'temporary',scope):await verify(profile,refreshed.data?.session,scope);
    }catch{result=failure('temporary',scope)}
   }
   if(result.value)return result.value;
  }
  if(recover)onFailure(result.code);
  return null;
 };
}

// Read-only, bounded categories for the failure screen. No token, user ID,
// session ID, email, raw storage value or network request leaves this function.
export function describeShoAuthStorage(read){
 try{
  const raw=read();
  if(raw===null||raw===undefined)return 'absent';
  if(typeof raw!=='string'||raw.length>262144)return 'invalid';
  const stored=JSON.parse(raw);
  if(!stored||typeof stored!=='object'||Array.isArray(stored))return 'invalid';
  return typeof stored.access_token==='string'&&stored.access_token.length>0&&typeof stored.refresh_token==='string'&&stored.refresh_token.length>0?'present':'incomplete';
 }catch(e){return e instanceof SyntaxError?'invalid':'unavailable'}
}
