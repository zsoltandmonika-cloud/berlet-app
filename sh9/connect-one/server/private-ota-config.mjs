// Operator-staged, default-off private OTA. No public object or widget credentials.
import {constants,openSync,fstatSync,readSync,closeSync} from 'node:fs';
import {isAbsolute} from 'node:path';
import {mountPrivateOta} from './private-ota-runtime.mjs';
const APP='hu.zsoltmonika.healthhubbridge';
const HASH=/^[a-f0-9]{64}$/;
const MAX=120*1024*1024;
function readPrivate(path,max,min=1){
 if(typeof path!=='string'||!isAbsolute(path)||typeof process.getuid!=='function'||typeof constants.O_NOFOLLOW!=='number')throw Error('invalid_private_ota_file');
 const fd=openSync(path,constants.O_RDONLY|constants.O_NOFOLLOW|constants.O_NONBLOCK);
 try{
  const s=fstatSync(fd);
  if(!s.isFile()||s.uid!==process.getuid()||(s.mode&0o077)!==0||s.size<min||s.size>max)throw Error('invalid_private_ota_file');
  // Read only the bounded initial size; never follow a growing file indefinitely.
  const bytes=Buffer.alloc(s.size);
  let offset=0;
  while(offset<bytes.length){
   const count=readSync(fd,bytes,offset,bytes.length-offset,offset);
   if(count<=0)throw Error('private_ota_file_changed');
   offset+=count;
  }
  const after=fstatSync(fd);
  if(after.size!==s.size||after.mtimeMs!==s.mtimeMs||after.ctimeMs!==s.ctimeMs)throw Error('private_ota_file_changed');
  return bytes;
 }finally{closeSync(fd)}
}
export function configurePrivateOta({existingHandler,env=process.env,pool,allowedOrigin,authorizeProfile,rateLimit}={}){
 if(typeof existingHandler!=='function')throw Error('invalid_private_ota_handler');
 if(env.CO_PRIVATE_OTA_ENABLED!=='true')return existingHandler;
 if(typeof pool?.query!=='function')throw Error('private_ota_acl_unavailable');
 // These paths are fixed by the local operator, not request data. Metadata must
 // be generated after independent APK signer, package, version and hash checks.
 const info=JSON.parse(readPrivate(env.CO_PRIVATE_OTA_APPROVED_MANIFEST,8192).toString('utf8'));
 if(!info||typeof info!=='object'||Array.isArray(info)||Object.keys(info).sort().join(',')!=='applicationId,grants,sha256,signerSha256,version,versionCode'||info.applicationId!==APP||!HASH.test(info.signerSha256??'')||info.signerSha256!=='1045e5cc520eded12ebdec76eaf946cda0888f8cbccc7a2cdfc62a6aec92eb1e')throw Error('invalid_private_ota_approval');
 const bytes=readPrivate(env.CO_PRIVATE_OTA_APPROVED_APK,MAX,10000);
 const release={applicationId:info.applicationId,grants:info.grants,sha256:info.sha256,version:info.version,versionCode:info.versionCode,bytes};
 return mountPrivateOta({existingHandler,release,allowedOrigin,authorizeProfile,rateLimit,
  // This DB function verifies current profile ACL and session only; no widget
  // token or widget enrollment is accepted by the OTA authorization boundary.
  recheckGrant:async({ownerId,sessionId,profile})=>{
   const r=await pool.query('SELECT sho_connect_one_private.widget_session_allowed($1::uuid,$2::uuid,$3) AS allowed',[ownerId,sessionId,profile]);
   return r.rows[0]?.allowed===true;
  }});
}
