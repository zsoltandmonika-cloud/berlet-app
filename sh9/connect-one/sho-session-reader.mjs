// Use the existing Family Guard auth client, never a service-role credential.
// Client-side checks are for stale-response isolation; server remains authorization authority.
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function createExistingShoSessionReader({client,currentProfile,decodePayload}){
 if(typeof client?.auth?.getSession!=='function'||typeof client?.auth?.getUser!=='function'||typeof currentProfile!=='function'||typeof decodePayload!=='function')throw Error('invalid_session_reader');
 return async profile=>{
  if(!['m','z'].includes(profile)||currentProfile()!==profile)return null;
  try{
   const {data,error}=await client.auth.getSession();
   const token=data?.session?.access_token;
   if(error||typeof token!=='string')return null;
   const claims=decodePayload(token);
   if(!UUID.test(claims?.sub??'')||!UUID.test(claims?.session_id??''))return null;
   const result=await client.auth.getUser(token);
   if(result.error||result.data?.user?.id!==claims.sub||currentProfile()!==profile)return null;
   return {accessToken:token,ownerId:claims.sub,sessionId:claims.session_id};
  }catch{return null}
 };
}
