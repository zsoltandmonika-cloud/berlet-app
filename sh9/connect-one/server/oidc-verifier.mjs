// Server-only OIDC verification for Connect One's existing v2 authorization-code flow.
// No token is sent to a discovery service; only public signing keys are fetched.
import {createPublicKey,verify,createHash,timingSafeEqual} from 'node:crypto';
const CONSUMER='9188040d-6c67-4c5b-b112-36a304b66dad';
const GOOGLE_KEYS='https://www.googleapis.com/oauth2/v3/certs';
const MS_KEYS='https://login.microsoftonline.com/common/discovery/v2.0/keys';
const GUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
function fail(){throw Error('unverified_provider_identity')}
function decode(s,max){
 if(typeof s!=='string'||!s||s.length>max||!/^[A-Za-z0-9_-]+$/.test(s))fail();
 const b=Buffer.from(s,'base64url');if(b.toString('base64url')!==s)fail();return b;
}
function json(s){try{const v=JSON.parse(decode(s,32768).toString('utf8'));if(!v||Array.isArray(v)||typeof v!=='object')fail();return v}catch{fail()}}
function equal(a,b){if(typeof a!=='string'||typeof b!=='string')return false;const x=Buffer.from(a),y=Buffer.from(b);return x.length===y.length&&timingSafeEqual(x,y)}
function issuerFor(provider,c,allowedTenants){
 if(provider==='gmail'){
  if(!['accounts.google.com','https://accounts.google.com'].includes(c.iss))fail();
  return 'https://accounts.google.com';
 }
 if(!['outlook','m365'].includes(provider)||typeof c.tid!=='string'||!GUID.test(c.tid)||c.ver!=='2.0')fail();
 if(provider==='outlook'&&c.tid!==CONSUMER||provider==='m365'&&(c.tid===CONSUMER||!allowedTenants.has(c.tid)))fail();
 const issuer='https://login.microsoftonline.com/'+c.tid+'/v2.0';
 if(c.iss!==issuer)fail();return issuer;
}
export function createOidcVerifier({fetcher=globalThis.fetch,now=Date.now,allowedM365Tenants=[]}={}){
 const tenants=new Set(allowedM365Tenants);
 if([...tenants].some(t=>typeof t!=='string'||!GUID.test(t)||t===CONSUMER))throw Error('invalid_tenant_configuration');
 const cache=new Map();
 async function keys(url,force=false){
  const existing=cache.get(url);if(!force&&existing?.until>now())return existing.keys;
  const r=await fetcher(url,{method:'GET',redirect:'error',headers:{Accept:'application/json'},signal:AbortSignal.timeout(10000)});
  if(!r.ok)fail();const data=await r.json();if(!Array.isArray(data?.keys)||data.keys.length>100)fail();
  cache.set(url,{keys:data.keys,until:now()+300000});return data.keys;
 }
 function matching(list,h,provider,issuer){
  return list.filter(k=>k?.kid===h.kid&&k.kty==='RSA'&&(k.use===undefined||k.use==='sig')&&(k.alg===undefined||k.alg==='RS256')&&(provider==='gmail'||k.issuer===issuer||k.issuer==='https://login.microsoftonline.com/{tenantid}/v2.0'));
 }
 return async function verifyIdentity({provider,idToken,accessToken,nonce,clientId}){
  if(typeof idToken!=='string'||idToken.length>65536||typeof nonce!=='string'||!nonce||typeof clientId!=='string'||!clientId)fail();
  const parts=idToken.split('.');if(parts.length!==3)fail();
  const [head,payload,sig]=parts,h=json(head),c=json(payload);
  if(h.alg!=='RS256'||typeof h.kid!=='string'||!h.kid||h.kid.length>512||h.crit!==undefined)fail();
  const issuer=issuerFor(provider,c,tenants),t=now()/1000;
  if(c.aud!==clientId||c.azp!==undefined&&c.azp!==clientId||!equal(c.nonce,nonce)||typeof c.sub!=='string'||!c.sub||c.sub.length>512)fail();
  if(!Number.isFinite(c.exp)||!Number.isFinite(c.iat)||c.exp<=t||c.iat>t+60||c.iat<t-3600||c.exp<=c.iat||c.nbf!==undefined&&(!Number.isFinite(c.nbf)||c.nbf>t+60))fail();
  if(c.at_hash!==undefined){
   if(typeof accessToken!=='string'||!accessToken)fail();
   if(!equal(c.at_hash,createHash('sha256').update(accessToken).digest().subarray(0,16).toString('base64url')))fail();
  }
  const url=provider==='gmail'?GOOGLE_KEYS:MS_KEYS;
  let candidates=matching(await keys(url),h,provider,issuer);
  if(candidates.length===0)candidates=matching(await keys(url,true),h,provider,issuer);
  if(candidates.length!==1)fail();
  try{
   const key=createPublicKey({key:candidates[0],format:'jwk'});
   if(key.asymmetricKeyType!=='rsa'||key.asymmetricKeyDetails.modulusLength<2048||!verify('RSA-SHA256',Buffer.from(head+'.'+payload),key,decode(sig,2048)))fail();
  }catch{fail()}
  return {issuer,subject:c.sub};
 };
}
