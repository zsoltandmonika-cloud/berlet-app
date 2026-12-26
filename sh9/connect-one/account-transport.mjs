// Connect One: authenticated transport boundary for READ operations only.
// The trusted broker must validate the server-side owner session, account membership,
// provider identity, consent and expiry. A UI profile string is NOT authentication.
import {accountKey} from './account-model.mjs';
import {isGraphInboxPage,isGraphInboxPath} from './graph-inbox-route.mjs';

const allowed = Object.freeze({
 gmail: [
  ['https://gmail.googleapis.com', /^\/gmail\/v1\/users\/me\/messages(?:\/[A-Za-z0-9_-]+)?$/],
  ['https://www.googleapis.com', /^\/calendar\/v3\/calendars\/primary\/events$/]
 ],
 outlook: [['https://graph.microsoft.com', /^\/v1\.0\/me\/calendarView$/]],
 m365: [['https://graph.microsoft.com', /^\/v1\.0\/me\/calendarView$/]]
});
function checkedUrl(provider, raw) {
 if(typeof raw!=='string'||raw.length>20000||/[\u0000-\u001f\u007f\\]/.test(raw))throw Error('unsafe_provider_url');
 const inbox=(provider==='outlook'||provider==='m365')&&isGraphInboxPage(raw);
 if(raw.includes(' ')&&!inbox)throw Error('unsafe_provider_url');
 const u=new URL(raw);
 if(u.username||u.password||u.hash||!(inbox&&u.origin==='https://graph.microsoft.com'&&isGraphInboxPath(u.pathname)||allowed[provider]?.some(([origin,path])=>u.origin===origin&&path.test(u.pathname))))throw Error('unsafe_provider_url');
 return u.href;
}
function checkedHeaders(headers={}) {
 const out={Accept:'application/json'};
 for(const [key,value] of Object.entries(headers)){
  if(key.toLowerCase()!=='prefer'||typeof value!=='string'||value.length>150||/[\r\n]/.test(value))throw Error('unsafe_header');
  out.Prefer=value;
 }
 return out;
}
export function createAccountTransport({account, authorize, fetcher=globalThis.fetch, now=Date.now}){
 const key=accountKey(account.profile,account.provider,account.id);
 if(key!==account.key||typeof authorize!=='function'||typeof fetcher!=='function')throw Error('invalid_transport');
 const binding=Object.freeze({key,profile:account.profile,provider:account.provider,id:account.id});
 return async function getJson(raw,{method='GET',headers={},signal}={}){
  if(method!=='GET')throw Error('read_only_transport');
  const url=checkedUrl(binding.provider,raw), safe=checkedHeaders(headers);
  if(signal?.aborted)throw Error('request_aborted');
  // Call the trusted broker for every request so it can enforce revocation and expiry.
  const grant=await authorize(binding);
  if(!grant||grant.accountKey!==key||typeof grant.accessToken!=='string'||!grant.accessToken||/[\r\n]/.test(grant.accessToken)||!Number.isFinite(grant.expiresAt)||grant.expiresAt<=now()+30000)throw Error('reauthentication_required');
  if(signal?.aborted)throw Error('request_aborted');
  const response=await fetcher(url,{method:'GET',headers:{...safe,Authorization:'Bearer '+grant.accessToken},redirect:'error',cache:'no-store',credentials:'omit',signal});
  if(response.status===401)throw Error('reauthentication_required');
  if(response.status===403)throw Error('provider_permission_denied');
  if(response.status===429)throw Error('provider_rate_limited');
  if(!response.ok){const e=new Error('provider_request_failed');e.providerStatus=response.status;throw e;}
  return response.json();
 };
}
