// Oracle-only reader. Private Ed25519 key never leaves the host.
// The endpoint must independently verify the signature, freshness, owner enrollment and current registry row.
import {createPrivateKey,randomBytes,sign,createHash} from 'node:crypto';
import {lstatSync,readFileSync} from 'node:fs';
import {verifyProjectRegistryRow} from './project-dispatcher.mjs';
const endpoint='https://vhsrupphzcjkdrusonzh.supabase.co/functions/v1/sho-mc-registry-reader-v1';
const sha40=/^[a-f0-9]{40}$/;
const pathOk=p=>typeof p==='string'&&p.length<=240&&/^sh9\/[A-Za-z0-9_.-]+(?:\/[A-Za-z0-9_.-]+)*$/.test(p)&&p.split('/').every(s=>s!=='.'&&s!=='..');
// Existing Smart Travel CSS links outside sh9 are dependency-hash only.
const externalDependencyHashes=new Set(['healthhub/guardian/family-favorite-route-v1.css','healthhub/guardian/guardian-nearby-departures-v975.css']);
export function registryMessage(id,at,nonce){return ['SHO-MC-REGISTRY-READ-V1',id,String(at),nonce].join('\n')}
export function loadMachineKey(path){
 const st=lstatSync(path);
 if(!st.isFile()||st.isSymbolicLink()||st.uid!==process.getuid()||(st.mode&0o077)!==0||st.size>4096)throw Error('UNSAFE_PROJECT_MACHINE_KEY');
 const key=createPrivateKey(readFileSync(path));
 if(key.asymmetricKeyType!=='ed25519')throw Error('PROJECT_MACHINE_KEY_TYPE_INVALID');
 return key;
}
async function boundedBytes(r,max){
 if(!r.ok||!r.body)throw Error('PROJECT_SOURCE_UNAVAILABLE');
 const chunks=[];let size=0;
 for await(const c of r.body){size+=c.byteLength;if(size>max)throw Error('PROJECT_RESPONSE_LIMIT');chunks.push(Buffer.from(c))}
 return Buffer.concat(chunks);
}
async function bounded(r,max){return new TextDecoder('utf-8',{fatal:true}).decode(await boundedBytes(r,max))}
export function createRegistryReader({key,fetcher=globalThis.fetch,now=Date.now,nonce=()=>randomBytes(24).toString('base64url')}){
 if(key?.type!=='private'||key.asymmetricKeyType!=='ed25519')throw Error('PROJECT_MACHINE_KEY_REQUIRED');
 return async id=>{
  if(!['MC-002','MC-003'].includes(id))throw Error('UNAPPROVED_PROJECT_REQUEST');
  const at=now(),n=nonce();
  if(!Number.isSafeInteger(at)||!(/^[A-Za-z0-9_-]{32}$/).test(n))throw Error('PROJECT_REQUEST_INVALID');
  const signature=sign(null,Buffer.from(registryMessage(id,at,n)),key).toString('base64url');
  const r=await fetcher(endpoint,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({id,at,nonce:n,signature}),redirect:'error',cache:'no-store',signal:AbortSignal.timeout(10000)});
  if(r.status===401||r.status===403)throw Error('PROJECT_MACHINE_AUTH_DENIED');
  const row=JSON.parse(await bounded(r,350000));
  if(row?.request_id!==id||!Number.isSafeInteger(row.revision)||row.revision<0)throw Error('PROJECT_REGISTRY_RESPONSE_INVALID');
  verifyProjectRegistryRow(row);
  return row;
 };
}
export function createPublicRepositoryReader({fetcher=globalThis.fetch}={}){
 async function request(url){return fetcher(url,{headers:{accept:'application/json, text/plain;q=0.9'},redirect:'error',cache:'no-store',signal:AbortSignal.timeout(15000)})}
 async function sourceResponse(ref,path,dependencyOnly=false){
  if(!sha40.test(ref)||(!pathOk(path)&&!(dependencyOnly&&externalDependencyHashes.has(path))))throw Error('PROJECT_SOURCE_PATH_INVALID');
  return request('https://raw.githubusercontent.com/zsoltandmonika-cloud/berlet-app/'+ref+'/'+path.split('/').map(encodeURIComponent).join('/'));
 }
 return {
  async readTargetCommit(){
   const r=await request('https://api.github.com/repos/zsoltandmonika-cloud/berlet-app/git/ref/heads/main');
   const j=JSON.parse(await bounded(r,100000));
   if(!sha40.test(j?.object?.sha??''))throw Error('PROJECT_MAIN_UNVERIFIED');
   return j.object.sha;
  },
  async readMainComparison(base,head){
   if(!sha40.test(base)||!sha40.test(head)||base===head)throw Error('PROJECT_COMPARE_REF_INVALID');
   const r=await request('https://api.github.com/repos/zsoltandmonika-cloud/berlet-app/compare/'+base+'...'+head);
   // No pagination or truncation can be treated as evidence of safe drift.
   if(r.headers.get('link'))throw Error('PROJECT_COMPARE_INCOMPLETE');
   return JSON.parse(await bounded(r,2000000));
  },
  async readSource(ref,path){
   const r=await sourceResponse(ref,path);
   if(r.status===404)return null;
   return bounded(r,300000);
  },
  // Hash bytes, not decoded text, so binary assets are verified exactly.
  async readDependencyHash(ref,path){
   const r=await sourceResponse(ref,path,true);
   if(r.status===404)return null;
   return createHash('sha256').update(await boundedBytes(r,4000000)).digest('hex');
  }
 };
}
