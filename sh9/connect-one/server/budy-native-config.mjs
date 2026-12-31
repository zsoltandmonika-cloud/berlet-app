// Optional Firebase transport configuration. Normal Connect One starts without
// Firebase, ADC, or any extra module installed. No keys are read into this code.
import {createBudyFcmSender} from './budy-native-delivery.mjs';
const SCOPE='https://www.googleapis.com/auth/firebase.messaging';
const projectPattern=/^[a-z][a-z0-9-]{4,29}$/;
export async function configureBudyNative({env=process.env,pool,budyEnabled=false,mailPushSend,loadAuth=()=>import('google-auth-library'),fetcher=globalThis.fetch,clock=Date.now}={}){
 if(env.CO_BUDY_NATIVE_ENABLED!=='true')return {nativePairingEnabled:false,budyNativeSender:null,budyNativeTestSender:null};
 if(!budyEnabled||typeof mailPushSend!=='function'||typeof pool?.query!=='function')throw Error('budy_native_prerequisites_missing');
 const projectId=env.CO_BUDY_FIREBASE_PROJECT_ID;
 if(typeof projectId!=='string'||!projectPattern.test(projectId))throw Error('invalid_native_push_config');
 // Preflight schema only; no migration, live credential mint or push on startup.
 await pool.query('SELECT code_hash FROM sho_connect_one_private.budy_native_pairings LIMIT 0');
 await pool.query('SELECT key_hash,test_id,test_expires_at,tested_at,enabled,fcm_token FROM sho_connect_one_private.budy_native_devices LIMIT 0');
 // Google library handles Application Default Credentials and refreshes the
 // short-lived OAuth token. No hand-written JWT signing or permanent bearer.
 let GoogleAuth;
 try{({GoogleAuth}=await loadAuth())}catch{throw Error('budy_google_auth_library_missing')}
 if(typeof GoogleAuth!=='function')throw Error('invalid_native_push_config');
 const auth=new GoogleAuth({scopes:[SCOPE],projectId});
 const getAccessToken=async({signal}={})=>{
  if(signal?.aborted)throw Error('request_aborted');
  const client=await auth.getClient();
  const result=await client.getAccessToken();
  if(signal?.aborted||typeof result?.token!=='string'||!result.token)throw Error('budy_native_token_unavailable');
  return result.token;
 };
 const common={projectId,getAccessToken,fetcher,clock};
 // Pairing and synthetic tests must never divert ordinary mail delivery.
 const live=env.CO_BUDY_NATIVE_LIVE_ENABLED==='true';
 return {nativePairingEnabled:true,budyNativeSender:live?createBudyFcmSender(common):null,budyNativeTestSender:createBudyFcmSender({...common,testMode:true})};
}
