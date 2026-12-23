// Direct browser-to-personal-runtime control. No hosted relay, provider token,
// persistent bearer, cookie, health session, automatic retries or new windows.
import {privateRuntimeUrl} from './personal-runtime-link.mjs?v=20261221-5';
const allowed=/^\/api\/(?:login|logout|projects(?:\/MC-00[23]\/command)?|missions(?:\/m-[a-f0-9-]{36}(?:\/command|\/artifact\/[1-6]\/(?:candidate|original|qa))?)?)$/;
export function createPwaTransport({runtime,fetcher=globalThis.fetch}){
 const base=privateRuntimeUrl(runtime);if(!base)throw Error('INVALID_PRIVATE_RUNTIME');
 let bearer=null;
 function clear(){bearer=null}
 async function request(path,data){
  if(typeof path!=='string'||!allowed.test(path))throw Error('INVALID_CONTROL_PATH');
  const login=path==='/api/login',method=data===undefined?'GET':'POST';
  if((path==='/api/projects'&&method!=='GET')||(/^\/api\/projects\/MC-00[23]\/command$/.test(path)&&method!=='POST'))throw Error('INVALID_CONTROL_PATH');
  if(login){if(method!=='POST'||data?.tailnet!==true||data?.personalControl!==true)throw Error('OWNER_LOGIN_REQUIRED');clear()}
  else if(!bearer){const e=Error('OWNER_LOGIN_REQUIRED');e.status=401;throw e}
  const headers={...(data===undefined?{}:{'content-type':'application/json'}),...(bearer?{authorization:'Bearer '+bearer}:{})};
  let r;
  try{r=await fetcher(new URL('pwa-'+path.slice(1),base).href,{method,headers,...(data===undefined?{}:{body:JSON.stringify(data)}),mode:'cors',credentials:'omit',cache:'no-store',redirect:'error',referrerPolicy:'no-referrer',targetAddressSpace:'local',signal:AbortSignal.timeout(12000)})}catch{throw Error('PRIVATE_NETWORK_UNAVAILABLE')}
  let result;try{result=await r.json()}catch{throw Error('CONTROL_PROTOCOL_INVALID')}
  if(!r.ok){if(r.status===401||r.status===403)clear();const e=Error(typeof result?.error==='string'&&/^[A-Z_]{1,100}$/.test(result.error)?result.error:'CONTROL_REQUEST_FAILED');e.status=r.status;throw e}
  if(login){
   if(result?.authenticated!==true||result.mode!=='personal-self-hosted-control'||typeof result.sessionToken!=='string'||!/^[A-Za-z0-9_-]{43}$/.test(result.sessionToken)){clear();throw Error('CONTROL_PROTOCOL_INVALID')}
   bearer=result.sessionToken;return {authenticated:true}
  }
  if(path==='/api/logout')clear();
  return result
 }
 function release(){const token=bearer;clear();if(!token)return;try{void fetcher(new URL('pwa-api/logout',base).href,{method:'POST',headers:{'content-type':'application/json',authorization:'Bearer '+token},body:'{}',mode:'cors',credentials:'omit',cache:'no-store',redirect:'error',referrerPolicy:'no-referrer',targetAddressSpace:'local',keepalive:true}).catch(()=>{})}catch{}}
 return {request,clear,release}
}
