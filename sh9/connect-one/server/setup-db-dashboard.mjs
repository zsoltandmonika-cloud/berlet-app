// Owner-local fallback if the existing database admin password is unavailable.
// Only the SCRAM verifier goes from the private terminal to the Supabase SQL Editor.
// Never send the verifier or local configuration to chat, GitHub or diagnostics.
import {randomBytes,pbkdf2Sync,createHmac,createHash} from 'node:crypto';
import {readFileSync,writeFileSync,mkdirSync,lstatSync,existsSync,renameSync} from 'node:fs';
import {join} from 'node:path';
import {homedir} from 'node:os';
import {Client} from 'pg';
const mode=process.argv[2],role='sho_connect_one_runtime',ref='vhsrupphzcjkdrusonzh';
const host='aws-1-eu-central-1.pooler.supabase.com';
const dir=join(homedir(),'.config','sho-connect-one'),file=join(dir,'database.env'),ca=join(dir,'supabase-ca.crt');
function protect(path,isDir=false){
 const s=lstatSync(path);if((isDir?!s.isDirectory():!s.isFile())||s.uid!==process.getuid()||(s.mode&0o077)!==0)throw Error('UNSAFE_LOCAL_PATH');
}
function verifier(password){
 const salt=randomBytes(16),n=4096,dk=pbkdf2Sync(password,salt,n,32,'sha256');
 const client=createHmac('sha256',dk).update('Client Key').digest();
 return 'SCRAM-SHA-256$'+n+':'+salt.toString('base64')+'$'+createHash('sha256').update(client).digest('base64')+':'+createHmac('sha256',dk).update('Server Key').digest('base64');
}
function readLocal(){
 protect(file);const env=Object.fromEntries(readFileSync(file,'utf8').trimEnd().split('\n').map(l=>[l.slice(0,l.indexOf('=')),l.slice(l.indexOf('=')+1)]));
 if(env.CO_DB_HOST!==host||env.CO_DB_USER!==role+'.'+ref||env.CO_SUPABASE_URL!=='https://'+ref+'.supabase.co'||env.CO_DB_CA_FILE!==ca||! /^[A-Za-z0-9_-]{43}$/.test(env.CO_DB_PASSWORD??'')||! /^[A-Za-z0-9_-]{43}$/.test(env.CO_VAULT_KEY_B64??''))throw Error('INVALID_LOCAL_CONFIG');
 return env;
}
let stage='CONFIG';
async function main(){
 process.umask(0o077);mkdirSync(dir,{recursive:true,mode:0o700});protect(dir,true);protect(ca);
 if(mode==='prepare'){
  if(!existsSync(file)){
   const env=['CO_SUPABASE_URL=https://'+ref+'.supabase.co','CO_DB_HOST='+host,'CO_DB_USER='+role+'.'+ref,'CO_DB_PASSWORD='+randomBytes(32).toString('base64url'),'CO_DB_CA_FILE='+ca,'CO_VAULT_KEY_B64='+randomBytes(32).toString('base64url')].join('\n')+'\n';
   writeFileSync(file,env,{mode:0o600,flag:'wx'});
  }
  const env=readLocal();
  const sql="DO $co$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='sho_connect_one_runtime' AND NOT rolcanlogin AND NOT rolsuper AND NOT rolbypassrls AND NOT rolcreaterole AND NOT rolcreatedb) THEN RAISE EXCEPTION 'Unexpected Connect One role state'; END IF; ALTER ROLE sho_connect_one_runtime LOGIN PASSWORD '"+verifier(env.CO_DB_PASSWORD)+"'; END $co$;";
  console.log('Paste ONLY the following SQL line into your own Supabase SQL Editor. Never send it to chat.');
  console.log(sql);
  console.log('LOCAL_SECRETS=PROTECTED');
  return;
 }
 if(mode==='rotate'){
  // No admin or SQL Editor is needed: ordinary PostgreSQL roles may change their own password.
  // Persist the replacement before ALTER ROLE; never discard it on ambiguous network failure.
  const env=readLocal(),pending=join(dir,'database.rotation.pending');
  const connect=password=>new Client({host,port:5432,database:'postgres',user:env.CO_DB_USER,password,ssl:{ca:readFileSync(ca,'utf8'),rejectUnauthorized:true},connectionTimeoutMillis:10000,statement_timeout:10000,application_name:'sho-connect-one-rotate'});
  const check=async c=>{
   const {rows:[r]}=await c.query("SELECT current_user AS role, session_user AS login_role, (SELECT rolsuper OR rolbypassrls OR rolcreaterole OR rolcreatedb FROM pg_roles WHERE rolname=current_user) AS privileged");
   if(r?.role!==role||r.login_role!==role||r.privileged!==false)throw Error('UNSAFE_ROLE');
  };
  let next;
  if(existsSync(pending)){
   protect(pending);next=readFileSync(pending,'utf8');
   if(!/^[A-Za-z0-9_-]{43}$/.test(next)||next===env.CO_DB_PASSWORD)throw Error('INVALID_PENDING_ROTATION');
  }else{
   stage='ROTATION_PRECHECK';
   const old=connect(env.CO_DB_PASSWORD);
   try{
    await old.connect();await check(old);
    next=randomBytes(32).toString('base64url');
    writeFileSync(pending,next,{mode:0o600,flag:'wx',flush:true});
    stage='ROTATION_ALTER';
    await old.query("ALTER ROLE sho_connect_one_runtime PASSWORD '"+verifier(next)+"'");
   }finally{await old.end().catch(()=>{})}
  }
  stage='ROTATION_NEW_LOGIN';
  const fresh=connect(next);
  try{await fresh.connect();await check(fresh)}finally{await fresh.end().catch(()=>{})}
  stage='ROTATION_OLD_LOGIN_REJECTION';
  const obsolete=connect(env.CO_DB_PASSWORD);
  let rejected=false;
  try{await obsolete.connect()}
  catch(e){if(e?.code==='28P01'||/password authentication failed/i.test(e?.message??''))rejected=true;else throw e}
  finally{await obsolete.end().catch(()=>{})}
  if(!rejected)throw Error('OLD_LOGIN_STILL_ACCEPTED');
  stage='ROTATION_LOCAL_COMMIT';
  const tmp=join(dir,'database.env.rotation-new');
  const updated=readFileSync(file,'utf8').replace(/^CO_DB_PASSWORD=[A-Za-z0-9_-]{43}$/m,'CO_DB_PASSWORD='+next);
  if(!updated.includes('CO_DB_PASSWORD='+next+'\n'))throw Error('LOCAL_COMMIT_INVALID');
  if(existsSync(tmp)){protect(tmp);if(readFileSync(tmp,'utf8')!==updated)throw Error('LOCAL_COMMIT_CONFLICT')}
  else writeFileSync(tmp,updated,{mode:0o600,flag:'wx',flush:true});
  renameSync(tmp,file);
  // Remove only the transient duplicate secret after the atomic configuration update.
  const {unlinkSync}=await import('node:fs');unlinkSync(pending);
  console.log('CONNECT_ONE_PASSWORD_ROTATION=PASS\nNEW_LOGIN=VERIFIED\nOLD_LOGIN=REJECTED\nVAULT_KEY=UNCHANGED\nLIVE_OAUTH=DISABLED');
  return;
 }
 if(mode!=='verify')throw Error('INVALID_MODE');
 const env=readLocal();
 stage='RESTRICTED_TLS_CONNECTION';
 const c=new Client({host,port:5432,database:'postgres',user:env.CO_DB_USER,password:env.CO_DB_PASSWORD,ssl:{ca:readFileSync(ca,'utf8'),rejectUnauthorized:true},connectionTimeoutMillis:10000,statement_timeout:10000,application_name:'sho-connect-one-verify'});
 try{
  await c.connect();stage='ROLE_CHECK';
  const {rows:[r]}=await c.query("SELECT current_user AS role, (SELECT rolsuper OR rolbypassrls OR rolcreaterole OR rolcreatedb FROM pg_roles WHERE rolname=current_user) AS privileged, COALESCE((SELECT has_table_privilege(current_user,c.oid,'SELECT') FROM pg_catalog.pg_class c JOIN pg_catalog.pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='auth' AND c.relname='sessions'),true) AS raw_session_read, has_schema_privilege(current_user,'sho_connect_one_private','USAGE') AS private_schema, has_function_privilege(current_user,'sho_connect_one_private.session_is_present(uuid,uuid)','EXECUTE') AS session_check, sho_connect_one_private.session_is_present('00000000-0000-0000-0000-000000000000','00000000-0000-0000-0000-000000000000') AS invalid_session");
  if(r?.role!==role||r.privileged!==false||r.raw_session_read!==false||r.private_schema!==true||r.session_check!==true||r.invalid_session!==false)throw Error('ROLE_CHECK_FAILED');
  console.log('CONNECT_ONE_DB=PASS\nTLS_CERTIFICATE=VERIFIED\nRESTRICTED_ROLE=VERIFIED\nLOCAL_SECRETS=PROTECTED\nLIVE_OAUTH=DISABLED');
 }finally{await c.end().catch(()=>{})}
}
main().catch(e=>{console.error('CONNECT_ONE_DB=FAIL');console.error('STAGE='+stage);if(typeof e?.code==='string'&&/^[A-Z0-9_]{2,48}$/.test(e.code))console.error('ERROR_CODE='+e.code);process.exitCode=1});
