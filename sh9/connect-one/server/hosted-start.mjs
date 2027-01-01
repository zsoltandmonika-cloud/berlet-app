import {configureBudyNative} from './budy-native-config.mjs';
import {createDeparturePushDelivery} from './departure-push-delivery.mjs';
import {createMailPushDelivery} from './mail-notification-delivery.mjs';
// Production candidate runtime. No schema writes or provider calls at startup.
// The host supplies a private environment file and a dedicated pg connection.
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {Pool} from 'pg';
import {createConnectOneService} from './service.mjs';
import {createShoAuthorizer} from './sho-authorizer.mjs';
import {createConnectOneHttp} from './http-handler.mjs';
import {mountSmartAnswer} from './smart-answer-runtime.mjs';
import {oracleSmartComposeOptions} from './smart-compose-runtime.mjs';
import {createSmartComposeHttp} from '../../ask-lena/shared-task/smart-compose-http.mjs';
import {configurePrivateOta} from './private-ota-config.mjs';
import {oracleReviewedOptions} from './smart-answer-reviewed-relay.mjs';
import {createOAuthCallbackPage} from './oauth-callback-page.mjs';
import {createLocalRuntime,listenLocal} from './local-runtime.mjs';
const requireEnv=name=>{const value=process.env[name];if(!value)throw Error('missing_'+name);return value};
const providers=['gmail','outlook','m365'];
const role='sho_connect_one_runtime';
let pool,server,timer,notifications,departure;
function fixedLimiter(){
 let start=0,total=0;const clients=new Map();
 return async ({session})=>{
  const now=Date.now();if(now-start>=60000){start=now;total=0;clients.clear()}
  if(total>=120)return false;
  total++;
  const key=createHash('sha256').update(session.accessToken).digest('hex');
  const count=clients.get(key)??0;if(count>=60)return false;clients.set(key,count+1);return true;
 };
}
async function main(){
 const supabaseUrl=requireEnv('CO_SUPABASE_URL'),project=new URL(supabaseUrl);
 if(project.protocol!=='https:'||project.origin!==supabaseUrl||!/^https:\/\/[a-z0-9]+\.supabase\.co$/.test(supabaseUrl))throw Error('invalid_supabase_url');
 const projectRef=project.hostname.split('.')[0];
 const host=requireEnv('CO_DB_HOST'),user=requireEnv('CO_DB_USER');
 if(!((host==='db.'+projectRef+'.supabase.co'&&user===role)||(host.endsWith('.pooler.supabase.com')&&user===role+'.'+projectRef)))throw Error('invalid_db_endpoint');
 const externalOrigin=requireEnv('CO_EXTERNAL_ORIGIN'),shoOrigin=requireEnv('CO_SHO_ORIGIN');
 const callbackUrl=new URL(requireEnv('CO_CALLBACK_URL'));
 if(callbackUrl.origin!==externalOrigin||callbackUrl.search||callbackUrl.hash||!/^\/connect-one\/[a-zA-Z0-9/_-]+$/.test(callbackUrl.pathname))throw Error('invalid_callback_url');
 const key=requireEnv('CO_VAULT_KEY_B64');
 if(!/^[A-Za-z0-9_-]{43}$/.test(key)||Buffer.from(key,'base64url').length!==32)throw Error('invalid_vault_key');
 const registrations={};for(const provider of providers){
  const prefix='CO_'+provider.toUpperCase();
  const id=process.env[prefix+'_CLIENT_ID'],secret=process.env[prefix+'_CLIENT_SECRET'];
  if(Boolean(id)!==Boolean(secret))throw Error('incomplete_registration');
  if(id&&secret)registrations[provider]={clientId:id,clientSecret:secret,redirectUri:callbackUrl.href,mailWrite:process.env[prefix+'_MAIL_WRITE']==='true',mailDelete:process.env[prefix+'_MAIL_DELETE']==='true',calendarWrite:process.env[prefix+'_CALENDAR_WRITE']==='true',calendarFullEdit:process.env.CO_CALENDAR_FULL_EDIT_ENABLED==='true',mailFullCompose:process.env.CO_MAIL_FULL_COMPOSE_ENABLED==='true',contactsRead:process.env.CO_CONTACTS_READ_ENABLED==='true',...(provider==='gmail'?{markRead:process.env.CO_GMAIL_MARK_READ==='true'}:{})};
 }
 if(Object.keys(registrations).length===0)throw Error('no_provider_registration');
 const tenants=(process.env.CO_M365_TENANTS??'').split(',').filter(Boolean);
 if(registrations.m365&&tenants.length===0)throw Error('missing_m365_tenants');
 pool=new Pool({host,port:5432,database:'postgres',user,password:requireEnv('CO_DB_PASSWORD'),
  ssl:{ca:readFileSync(requireEnv('CO_DB_CA_FILE'),'utf8'),rejectUnauthorized:true},
  max:2,connectionTimeoutMillis:8000,idleTimeoutMillis:20000,statement_timeout:20000,application_name:'sho-connect-one'});
 pool.on('error',()=>console.error('CONNECT_ONE_POOL_ERROR'));
 const {rows:[db]}=await pool.query("SELECT current_user AS role, (SELECT rolsuper OR rolbypassrls OR rolcreaterole OR rolcreatedb FROM pg_roles WHERE rolname=current_user) AS privileged, COALESCE((SELECT has_table_privilege(current_user,c.oid,'SELECT') FROM pg_catalog.pg_class c JOIN pg_catalog.pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='auth' AND c.relname='sessions'),true) AS raw_session_read, has_schema_privilege(current_user,'sho_connect_one_private','USAGE') AS private_schema, has_function_privilege(current_user,'sho_connect_one_private.session_is_present(uuid,uuid)','EXECUTE') AS session_check");
 if(db?.role!==role||db.privileged!==false||db.raw_session_read!==false||db.private_schema!==true||db.session_check!==true)throw Error('unsafe_database_role');
 // Verify new schema and runtime permissions before the health endpoint can report ready.
 await pool.query('SELECT display_name,display_color,mail_signature,mail_notification FROM sho_connect_one_private.connections LIMIT 0');
 await pool.query('SELECT rules FROM sho_connect_one_private.smart_folders LIMIT 0');
 await pool.query('SELECT cursor FROM sho_connect_one_private.mail_notification_state LIMIT 0');
 await pool.query('SELECT event_key FROM sho_connect_one_private.mail_notification_receipts LIMIT 0');
 const authorizeProfile=createShoAuthorizer({supabaseUrl,publishableKey:requireEnv('CO_SUPABASE_PUBLISHABLE_KEY'),
  checkLiveSession:async({ownerId,sessionId})=>{
   const {rows}=await pool.query('SELECT sho_connect_one_private.session_is_present($1::uuid,$2::uuid) AS present',[ownerId,sessionId]);
   return rows[0]?.present===true;
  }});
 const mailPushSend=process.env.CO_MAIL_NOTIFICATIONS==='true'?createMailPushDelivery({supabaseUrl,secret:requireEnv('CO_MAIL_PUSH_SECRET_HEX')}):null;
 if(mailPushSend){const {rows:[r]}=await pool.query("SELECT has_function_privilege(current_user,'sho_connect_one_private.resolve_mail_push_device(uuid,uuid,text,text,uuid)','EXECUTE') AS ready");if(r?.ready!==true)throw Error('notification_db_unavailable')}
 const departurePushSend=process.env.CO_DEPARTURE_ENABLED==='true'?createDeparturePushDelivery({supabaseUrl,secret:requireEnv('CO_DEPARTURE_PUSH_SECRET_HEX')}):null;
 if(departurePushSend){
  await pool.query('SELECT plan FROM sho_connect_one_private.departure_plans LIMIT 0');
  await pool.query('SELECT event_key FROM sho_connect_one_private.departure_receipts LIMIT 0');
  await pool.query('SELECT used FROM sho_connect_one_private.departure_probe_budget LIMIT 0');
  const {rows:[r]}=await pool.query("SELECT has_function_privilege(current_user,'sho_connect_one_private.resolve_mail_push_device(uuid,uuid,text,text,uuid)','EXECUTE') AS ready");if(r?.ready!==true)throw Error('departure_db_unavailable');
 }
 const nativeWidgets=process.env.CO_NATIVE_WIDGETS==='true';
 if(nativeWidgets){const {rows:[r]}=await pool.query("SELECT has_function_privilege(current_user,'sho_connect_one_private.widget_session_allowed(uuid,uuid,text)','EXECUTE') AS ready");if(r?.ready!==true)throw Error('widget_db_unavailable')}
 const budyEnabled=process.env.CO_BUDY_MAIL_ENABLED==='true';
 if(budyEnabled){if(!mailPushSend)throw Error('notification_db_unavailable');await pool.query('SELECT event_id,item_id FROM sho_connect_one_private.mail_notification_events LIMIT 0');await pool.query('SELECT account_ids FROM sho_connect_one_private.budy_mail_preferences LIMIT 0')}
 const budyNative=await configureBudyNative({pool,budyEnabled,mailPushSend});
 const service=createConnectOneService({...budyNative,budyEnabled,nativeAutoConnectEnabled:process.env.CO_BUDY_AUTO_CONNECT_ENABLED==='true',nativeWidgets,mailPushSend,departurePushSend,pool,registrations,keys:{v1:Buffer.from(key,'base64url')},activeKeyId:'v1',authorizeProfile,allowedM365Tenants:tenants});
 const rateLimit=fixedLimiter();
 const existingHandler=createConnectOneHttp({service,allowedOrigin:shoOrigin,rateLimit});
 // Deliberately no serverOptions. Never obtain a service-role key on Oracle.
 let serverOptions=null;
 if(process.env.CO_SMART_ANSWER_ENABLED==='true'){
  try{serverOptions=await oracleReviewedOptions({pool,service,authorizeProfile,supabaseUrl,publishableKey:requireEnv('CO_SUPABASE_PUBLISHABLE_KEY')});}catch{console.error('CONNECT_ONE_SMART_ANSWER_UNAVAILABLE')}
 }
 const smartHandler=mountSmartAnswer({existingHandler,allowedOrigin:shoOrigin,rateLimit,service,authorizeProfile,serverOptions});
 let composeAnswer=null;
 if(process.env.CO_SMART_COMPOSE_ENABLED==='true'){
  try{composeAnswer=oracleSmartComposeOptions({pool,service,authorizeProfile,supabaseUrl,publishableKey:requireEnv('CO_SUPABASE_PUBLISHABLE_KEY')});}catch{console.error('CONNECT_ONE_SMART_COMPOSE_UNAVAILABLE')}
 }
 const composeHandler=createSmartComposeHttp({enabled:!!composeAnswer,allowedOrigin:shoOrigin,rateLimit,answer:composeAnswer,existingHandler:smartHandler});
 let handler=composeHandler;
 // A missing/unapproved private APK must not interrupt normal mail/calendar.
 try{handler=configurePrivateOta({existingHandler:composeHandler,allowedOrigin:shoOrigin,rateLimit,pool,authorizeProfile})}catch{console.error('CONNECT_ONE_PRIVATE_OTA_UNAVAILABLE')}
 const callback=createOAuthCallbackPage({shoOrigin});
 const mailWriteEnabled=Object.values(registrations).some(r=>r.mailWrite===true||r.mailDelete===true);
 server=createLocalRuntime({handler,callback,callbackPath:callbackUrl.pathname,externalOrigin,ready:true,mailWriteEnabled});
 const port=Number(process.env.CO_RUNTIME_PORT??8891);
 if(![8891,8892].includes(port))throw Error('invalid_runtime_port');
 await listenLocal(server,port);
 notifications=service.notifications;notifications?.start();departure=service.departure;departure?.start();
 timer=setInterval(()=>{service.purgeExpiredTransactions(Date.now()).catch(()=>console.error('CONNECT_ONE_PURGE_FAILED'))},300000);timer.unref();
 console.log('CONNECT_ONE_RUNTIME_READY='+(mailWriteEnabled?'MAIL_WRITE_PILOT':'READ_ONLY'));
}
async function stop(){clearInterval(timer);await notifications?.stop();await departure?.stop();if(server?.listening)await new Promise(resolve=>server.close(resolve));if(pool)await pool.end()}
process.once('SIGTERM',()=>{stop().catch(()=>process.exitCode=1)});
process.once('SIGINT',()=>{stop().catch(()=>process.exitCode=1)});
main().catch(async()=>{console.error('CONNECT_ONE_STARTUP_FAILED');process.exitCode=1;await stop().catch(()=>{})});
