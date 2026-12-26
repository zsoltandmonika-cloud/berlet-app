// Server-only adapter for the existing Family Guard / SHO Supabase identity.
// Auth server verifies the JWT; profile ACL is checked as the authenticated user.
// A mandatory trusted live session lookup adds revocation protection.
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const profiles=Object.freeze({z:'zsolt',m:'monika'});
function payload(token){
 try{
  if(typeof token!=='string'||token.length>16384||!/^[-A-Za-z0-9_]+\.[-A-Za-z0-9_]+\.[-A-Za-z0-9_]+$/.test(token))return null;
  return JSON.parse(Buffer.from(token.split('.')[1],'base64url').toString('utf8'));
 }catch{return null}
}
export function createShoAuthorizer({supabaseUrl,publishableKey,checkLiveSession,fetcher=globalThis.fetch,now=Date.now}){
 const base=new URL(supabaseUrl);
 if(base.protocol!=='https:'||base.pathname!=='/'||base.username||base.password||base.search||base.hash||typeof publishableKey!=='string'||!publishableKey||typeof checkLiveSession!=='function')throw Error('invalid_auth_configuration');
 // Only a publishable/legacy anon key may be used, not a secret/service role.
 if(!publishableKey.startsWith('sb_publishable_')&&payload(publishableKey)?.role!=='anon')throw Error('invalid_auth_configuration');
 async function read(path,token){
  const res=await fetcher(new URL(path,base).href,{method:'GET',headers:{apikey:publishableKey,Authorization:'Bearer '+token,Accept:'application/json'},cache:'no-store',redirect:'error',signal:AbortSignal.timeout(8000)});
  if(!res.ok)return null;
  return res.json();
 }
 return async function authorizeProfile(session,profile){
  if(!Object.hasOwn(profiles,profile))return null;
  const token=session?.accessToken,c=payload(token),time=now()/1000;
  if(!c||!UUID.test(c.sub??'')||!UUID.test(c.session_id??'')||c.role!=='authenticated'||c.aud!=='authenticated'||c.iss!==base.origin+'/auth/v1'||!Number.isFinite(c.exp)||c.exp<=time||c.is_anonymous===true)return null;
  try{
   const user=await read('/auth/v1/user',token);
   if(user?.id!==c.sub||user.is_anonymous===true)return null;
   // Claims are used only after the Auth server verifies the exact token.
   if(await checkLiveSession({ownerId:c.sub,sessionId:c.session_id})!==true)return null;
   const q=new URLSearchParams({select:'profile_key',user_id:'eq.'+c.sub,profile_key:'eq.'+profiles[profile],limit:'2'});
   const grants=await read('/rest/v1/hh_profile_access?'+q,token);
   if(!Array.isArray(grants)||grants.length!==1||grants[0].profile_key!==profiles[profile])return null;
   return {id:c.sub,sessionId:c.session_id};
  }catch{return null}
 };
}
