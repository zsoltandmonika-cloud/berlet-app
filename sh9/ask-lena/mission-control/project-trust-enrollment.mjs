// Enroll existing independently issued public keys only. No local private-key
// creation, automatic trust, or replacement of already enrolled identities.
import {mkdirSync,lstatSync,readFileSync,openSync,writeFileSync,fsyncSync,closeSync,linkSync,unlinkSync,existsSync} from 'node:fs';
import {join} from 'node:path';
import {createPublicKey,randomUUID} from 'node:crypto';
import {sha256} from './project-dispatcher.mjs';
const roles=['funding','candidate-qa','device-uat','release-qa'];
const guard=(ok,code)=>{if(!ok)throw Error(code)},hash=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
function parsePublic(pem){
 guard(typeof pem==='string'&&/^-----BEGIN PUBLIC KEY-----\r?\n[A-Za-z0-9+/=\r\n]+-----END PUBLIC KEY-----\r?\n?$/.test(pem)&&Buffer.byteLength(pem)<=4096,'PUBLIC_KEY_ONLY_REQUIRED');
 const key=createPublicKey(pem);guard(key.asymmetricKeyType==='ed25519','ED25519_PUBLIC_KEY_REQUIRED');
 return {key,pem:key.export({type:'spki',format:'pem'}).toString(),fingerprint:sha256(key.export({type:'spki',format:'der'}))};
}
function readSafe(path,max){
 const s=lstatSync(path);guard(s.isFile()&&!s.isSymbolicLink()&&s.uid===process.getuid()&&(s.mode&0o077)===0&&s.size<=max,'TRUST_FILE_UNSAFE');
 return readFileSync(path,'utf8');
}
export function readTrustEnrollment(directory){
 const s=lstatSync(directory);guard(s.isDirectory()&&!s.isSymbolicLink()&&s.uid===process.getuid()&&(s.mode&0o077)===0,'TRUST_DIRECTORY_UNSAFE');
 const items=roles.map(role=>{
  const p=join(directory,role+'.pub.pem');
  if(!existsSync(p))return {role,status:'MISSING'};
  const x=parsePublic(readSafe(p,4096));return {role,status:'ENROLLED',fingerprint:x.fingerprint};
 });
 const set=new Set(items.filter(x=>x.status==='ENROLLED').map(x=>x.fingerprint));
 guard(set.size===items.filter(x=>x.status==='ENROLLED').length,'DISTINCT_LIVE_SOURCE_KEYS_REQUIRED');
 return {roles:items,allEnrolled:items.every(x=>x.status==='ENROLLED'),producerOperationVerified:false,activationEnabled:false};
}
export function enrollPublicSources({directory,manifest,expectedManifestSha256}){
 // Manifest is supplied by the owner after confirming producer fingerprints
 // out of band. The digest is an explicit pin, not proof of producer operation.
 guard(typeof manifest==='string'&&Buffer.byteLength(manifest)<30000&&hash(expectedManifestSha256)&&sha256(manifest)===expectedManifestSha256,'TRUST_MANIFEST_PIN_REQUIRED');
 const m=JSON.parse(manifest);
 guard(m.version===1&&Array.isArray(m.sources)&&m.sources.length===4&&new Set(m.sources.map(x=>x.role)).size===4,'TRUST_MANIFEST_INVALID');
 const entries=roles.map(role=>{
  const x=m.sources.find(x=>x.role===role);guard(x&&hash(x.fingerprint),'TRUST_ROLE_FINGERPRINT_REQUIRED');
  const k=parsePublic(x.publicKeyPem);guard(k.fingerprint===x.fingerprint,'TRUST_FINGERPRINT_MISMATCH');
  return {role,...k};
 });
 guard(new Set(entries.map(x=>x.fingerprint)).size===4,'DISTINCT_LIVE_SOURCE_KEYS_REQUIRED');
 mkdirSync(directory,{recursive:true,mode:0o700});
 const initial=readTrustEnrollment(directory);
 for(const x of entries){
  const before=initial.roles.find(v=>v.role===x.role);
  guard(before.status==='MISSING'||before.fingerprint===x.fingerprint,'TRUST_KEY_ROTATION_REQUIRES_REVIEW');
 }
 const lock=join(directory,'enroll.lock');let fd;
 try{fd=openSync(lock,'wx',0o600)}catch(e){if(e.code==='EEXIST')throw Error('TRUST_ENROLLMENT_LOCKED');throw e}
 const created=[];
 try{
  for(const x of entries){
   const path=join(directory,x.role+'.pub.pem');
   if(existsSync(path)){guard(parsePublic(readSafe(path,4096)).fingerprint===x.fingerprint,'TRUST_KEY_ROTATION_REQUIRES_REVIEW');continue}
   const tmp=join(directory,randomUUID()+'.tmp'),f=openSync(tmp,'wx',0o600);
   try{try{writeFileSync(f,x.pem);fsyncSync(f)}finally{closeSync(f)}linkSync(tmp,path);created.push(path)}finally{if(existsSync(tmp))unlinkSync(tmp)}
  }
  const result=readTrustEnrollment(directory);guard(result.allEnrolled,'TRUST_ENROLLMENT_INCOMPLETE');
  const d=openSync(directory,'r');try{fsyncSync(d)}finally{closeSync(d)}
  return result;
 }catch(e){for(const p of created)unlinkSync(p);throw e}
 finally{closeSync(fd);unlinkSync(lock)}
}
export function readTrustManifest(path){return readSafe(path,30000)}
