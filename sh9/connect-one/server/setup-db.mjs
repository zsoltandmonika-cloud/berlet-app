// Owner-only database provisioning; execute exclusively on the Oracle host.
// Never send secrets to ChatGPT, GitHub, logs, or command-line arguments.
import {randomBytes,pbkdf2Sync,createHmac,createHash} from 'node:crypto';
import {readFileSync,writeFileSync,mkdirSync,lstatSync,existsSync} from 'node:fs';
import {join} from 'node:path';
import {homedir} from 'node:os';
import {Client} from 'pg';
const role='sho_connect_one_runtime',ref='vhsrupphzcjkdrusonzh';
const host=process.env.CO_SETUP_DB_HOST??'';
const dir=join(homedir(),'.config','sho-connect-one');
const file=join(dir,'database.env'),caFile=join(dir,'supabase-ca.crt');
const direct=host==='db.'+ref+'.supabase.co';
function privatePath(path,type){
 const s=lstatSync(path);if((type==='dir'?!s.isDirectory():!s.isFile())||s.uid!==process.getuid()||(s.mode&0o077)!==0)throw Error('UNSAFE_LOCAL_PATH');
}
function scram(password){
 const salt=randomBytes(16),iterations=4096;
 const salted=pbkdf2Sync(password,salt,iterations,32,'sha256');
 const client=createHmac('sha256',salted).update('Client Key').digest();
 const stored=createHash('sha256').update(client).digest('base64');
 const server=createHmac('sha256',salted).update('Server Key').digest('base64');
 return 'SCRAM-SHA-256$'+iterations+':'+salt.toString('base64')+'$'+stored+':'+server;
}
const checkSql="SELECT current_user AS role, (SELECT rolsuper OR rolbypassrls OR rolcreaterole OR rolcreatedb FROM pg_roles WHERE rolname=current_user) AS privileged, COALESCE((SELECT has_table_privilege(current_user,c.oid,'SELECT') FROM pg_catalog.pg_class c JOIN pg_catalog.pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='auth' AND c.relname='sessions'),true) AS raw_session_read, has_schema_privilege(current_user,'sho_connect_one_private','USAGE') AS private_schema, has_function_privilege(current_user,'sho_connect_one_private.session_is_present(uuid,uuid)','EXECUTE') AS session_check, sho_connect_one_private.session_is_present('00000000-0000-0000-0000-000000000000','00000000-0000-0000-0000-000000000000') AS invalid_session";
let stage='CONFIG';
async function main(){
 process.umask(0o077);
 if(!direct&&!/^aws-[0-9]+-eu-central-1\.pooler\.supabase\.com$/.test(host))throw Error('INVALID_DB_HOST');
 mkdirSync(dir,{recursive:true,mode:0o700});privatePath(dir,'dir');privatePath(caFile,'file');
 const ssl={ca:readFileSync(caFile,'utf8'),rejectUnauthorized:true};
 const connect=(username,password)=>new Client({host,port:5432,database:'postgres',user:direct?username:username+'.'+ref,password,ssl,connectionTimeoutMillis:10000,statement_timeout:10000,application_name:'sho-connect-one-setup'});
 async function check(password){
  const c=connect(role,password);
  try{
   await c.connect();const {rows:[r]}=await c.query(checkSql);
   if(r?.role!==role||r.privileged!==false||r.raw_session_read!==false||r.private_schema!==true||r.session_check!==true||r.invalid_session!==false)throw Error('ROLE_CHECK_FAILED');
  }finally{await c.end().catch(()=>{})}
 }
 let pw;
 const existing=existsSync(file);
 if(existing){
  privatePath(file,'file');const raw=readFileSync(file,'utf8');
  if(!raw.includes('CO_DB_HOST='+host+'\n'))throw Error('CONFIG_HOST_MISMATCH');
  pw=raw.match(/^CO_DB_PASSWORD=([A-Za-z0-9_-]{43})$/m)?.[1];
  if(!pw||!/^CO_VAULT_KEY_B64=[A-Za-z0-9_-]{43}$/m.test(raw))throw Error('INVALID_EXISTING_CONFIG');
  stage='EXISTING_CONNECTION';
  try{await check(pw);console.log('CONNECT_ONE_DB=PASS (EXISTING CONFIG)');console.log('LIVE_OAUTH=DISABLED');return}catch{}
 }else pw=randomBytes(32).toString('base64url');
 stage='ADMIN_CONNECTION';
 const adminPassword=readFileSync(3,'utf8').replace(/\r?\n$/,'');
 if(!adminPassword)throw Error('MISSING_ADMIN_PASSWORD');
 const admin=connect('postgres',adminPassword);
 let activationAttempted=false;
 try{
  await admin.connect();
  stage='ROLE_PRECHECK';
  const {rows:[r]}=await admin.query("SELECT rolcanlogin,rolsuper,rolbypassrls,rolcreaterole,rolcreatedb FROM pg_roles WHERE rolname=$1",[role]);
  if(!r||r.rolcanlogin||r.rolsuper||r.rolbypassrls||r.rolcreaterole||r.rolcreatedb)throw Error('UNEXPECTED_ROLE_STATE');
  if(!existing){
   const env=['CO_SUPABASE_URL=https://'+ref+'.supabase.co','CO_DB_HOST='+host,'CO_DB_USER='+(direct?role:role+'.'+ref),'CO_DB_PASSWORD='+pw,'CO_DB_CA_FILE='+caFile,'CO_VAULT_KEY_B64='+randomBytes(32).toString('base64url')].join('\n')+'\n';
   writeFileSync(file,env,{mode:0o600,flag:'wx'});
  }
  stage='ROLE_ACTIVATION';
  // Locally generated SCRAM verifier, not the plaintext password, in SQL.
  activationAttempted=true;
  await admin.query("ALTER ROLE sho_connect_one_runtime LOGIN PASSWORD '"+scram(pw)+"'");
  stage='RESTRICTED_TLS_CHECK';
  // Supavisor can cache database role metadata. Allow a small bounded retry.
  let checked=false;
  for(let i=0;i<3;i++){try{await check(pw);checked=true;break}catch{if(i<2)await new Promise(r=>setTimeout(r,1500))}}
  if(!checked)throw Error('ROLE_CHECK_FAILED');
  console.log('CONNECT_ONE_DB=PASS');
  console.log('TLS_CERTIFICATE=VERIFIED');
  console.log('RESTRICTED_ROLE=VERIFIED');
  console.log('LOCAL_SECRETS=PROTECTED');
  console.log('LIVE_OAUTH=DISABLED');
 }catch(e){
  if(activationAttempted){
   try{await admin.query('ALTER ROLE sho_connect_one_runtime NOLOGIN');console.error('RUNTIME_ROLE=DISABLED_AFTER_FAILURE')}
   catch{console.error('RUNTIME_ROLE=CHECK_MANUALLY')}
  }
  throw e;
 }finally{await admin.end().catch(()=>{})}
}
main().catch(()=>{console.error('CONNECT_ONE_DB=FAIL');console.error('STAGE='+stage);process.exitCode=1});
