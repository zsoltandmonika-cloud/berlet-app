// Server-only confidential OAuth client. Never import in browser code.
const endpoints=Object.freeze({
 gmail:'https://oauth2.googleapis.com/token',
 outlook:'https://login.microsoftonline.com/consumers/oauth2/v2.0/token',
 m365:'https://login.microsoftonline.com/organizations/oauth2/v2.0/token'
});
const scopeList=(raw,provider)=>[...new Set((Array.isArray(raw)?raw:typeof raw==='string'?raw.split(/\s+/):[]).filter(s=>typeof s==='string'&&s).map(s=>provider==='gmail'?s:s.replace(/^https:\/\/graph\.microsoft\.com\//i,'').toLowerCase()))];
function configured(provider,registrations){
 if(!Object.hasOwn(endpoints,provider))throw Error('unsupported_provider');
 const reg=registrations[provider];
 if(typeof reg?.clientId!=='string'||!reg.clientId||typeof reg.clientSecret!=='string'||!reg.clientSecret)throw Error('oauth_not_configured');
 return reg;
}
function string(v){return typeof v==='string'&&v.length>0&&v.length<=65536}
export function createProviderTokenClient({registrations,fetcher=globalThis.fetch,now=Date.now}){
 async function request(provider,fields){
  const reg=configured(provider,registrations);
  let response;
  try{
   response=await fetcher(endpoints[provider],{method:'POST',redirect:'error',cache:'no-store',headers:{'Content-Type':'application/x-www-form-urlencoded',Accept:'application/json'},body:new URLSearchParams({client_id:reg.clientId,client_secret:reg.clientSecret,...fields}).toString(),signal:AbortSignal.timeout(15000)});
  }catch{throw Error('token_endpoint_unavailable')}
  let data;
  try{data=await response.json()}catch{throw Error('token_endpoint_invalid_response')}
  if(!response.ok){
   // Only fixed enum values and numeric provider codes; never log response text or credentials.
   const categories=['invalid_client','unauthorized_client','invalid_grant','interaction_required','consent_required','invalid_request','invalid_scope','invalid_resource','unsupported_grant_type','temporarily_unavailable','server_error'];
   const category=categories.includes(data?.error)?data.error:'other';
   const codes=Array.isArray(data?.error_codes)?data.error_codes.filter(v=>Number.isSafeInteger(v)&&v>0&&v<=99999999).slice(0,4):[];
   if(fields.grant_type==='authorization_code')console.warn('CONNECT_ONE_OAUTH_DIAG stage=token_exchange status='+response.status+' category='+category+' provider_codes='+(codes.join(',')||'none'));
   if(['invalid_grant','interaction_required','consent_required'].includes(data?.error))throw Error('reauthentication_required');
   if(response.status===429||response.status>=500)throw Error('token_endpoint_unavailable');
   throw Error('token_exchange_rejected');
  }
  if(!string(data?.access_token)||typeof data.token_type!=='string'||data.token_type.toLowerCase()!=='bearer'||!Number.isFinite(Number(data.expires_in))||Number(data.expires_in)<=30||Number(data.expires_in)>86400)throw Error('token_endpoint_invalid_response');
  return {accessToken:data.access_token,refreshToken:data.refresh_token,idToken:data.id_token,expiresAt:now()+Number(data.expires_in)*1000,scope:data.scope};
 }
 return Object.freeze({
  async exchange({provider,clientId,redirectUri,code,verifier}){
   const reg=configured(provider,registrations);
   if(reg.clientId!==clientId||reg.redirectUri!==redirectUri||!string(code)||typeof verifier!=='string'||!/^[A-Za-z0-9_-]{43,128}$/.test(verifier))throw Error('invalid_exchange_binding');
   const result=await request(provider,{grant_type:'authorization_code',code,code_verifier:verifier,redirect_uri:reg.redirectUri});
   return result;
  },
  async refresh({provider,grant}){
   if(!string(grant?.refreshToken)||!Array.isArray(grant.scopes)||!grant.scopes.length)throw Error('invalid_refresh_grant');
   const oldScopes=scopeList(grant.scopes,provider);
   const result=await request(provider,{grant_type:'refresh_token',refresh_token:grant.refreshToken});
   const scopes=result.scope===undefined?oldScopes:scopeList(result.scope,provider);
   if(!oldScopes.every(s=>scopes.includes(s)))throw Error('reauthentication_required');
   if(scopes.some(s=>!oldScopes.includes(s)))throw Error('unexpected_scope_expansion');
   if(result.refreshToken!==undefined&&!string(result.refreshToken))throw Error('token_endpoint_invalid_response');
   return {accessToken:result.accessToken,refreshToken:result.refreshToken??grant.refreshToken,expiresAt:result.expiresAt,scopes};
  }
 });
}
