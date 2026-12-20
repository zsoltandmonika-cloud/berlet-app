// Production activation entry point. Default closed; never refresh or copy Vault credentials.
import {connectRealtimeDashboard} from './realtime-dashboard.mjs';
import {connectMissionChat} from './mission-chat-ui.mjs';
const SESSION='hh-supabase-health-session-v1',REM='hh-health-vault-trusted-device-v332';
const SDK='https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.57.2/dist/umd/supabase.min.js';
const BASE='https://vhsrupphzcjkdrusonzh.supabase.co';
export function readVaultAccess(session,local,now=Date.now()){
 try{
  const a=JSON.parse(session.getItem(SESSION)||'null');
  const b=local.getItem(REM)==='yes'?JSON.parse(local.getItem(SESSION)||'null'):null;
  const s=[a,b].filter(x=>x&&typeof x.access_token==='string'&&Number.isFinite(x.expires_at)&&x.expires_at*1000>now+60000).sort((x,y)=>y.expires_at-x.expires_at)[0];
  return s?{token:s.access_token,expiresAt:s.expires_at*1000}:null;
 }catch{return null}
}
function loadSDK(){
 if(window.supabase?.createClient)return Promise.resolve(window.supabase);
 return new Promise((resolve,reject)=>{
  const s=document.createElement('script');s.src=SDK;s.async=true;s.referrerPolicy='no-referrer';
  s.onload=()=>window.supabase?.createClient?resolve(window.supabase):reject(Error('SDK_UNAVAILABLE'));
  s.onerror=()=>reject(Error('SDK_UNAVAILABLE'));document.head.append(s);
 });
}
export async function activateRealtime({gate,readAccess,verifyUser,createSDK,bind=connectRealtimeDashboard,chatGate=()=>false,bindChat=connectMissionChat}){
 if(typeof gate!=='function'||await gate()!==true)return {status:'cost-blocked'};
 const access=readAccess();
 if(!access)return {status:'login-required'};
 const user=await verifyUser(access.token);
 if(!user?.id||user.is_anonymous===true)return {status:'identity-unverified'};
 if(readAccess()?.token!==access.token)return {status:'session-changed'};
 const sdk=await createSDK(access.token);
 const listeners=new Set();
 const client={
  channel:sdk.channel.bind(sdk),from:sdk.from.bind(sdk),removeChannel:sdk.removeChannel.bind(sdk),
  auth:{
   getUser:async()=>({data:{user:await verifyUser(access.token)}}),
   onAuthStateChange(fn){listeners.add(fn);return {data:{subscription:{unsubscribe(){listeners.delete(fn)}}}}}
  }
 };
 const binding=await bind({client,ownerId:user.id,costGate:gate});
 let stopped=false,chat=null;
 if(await chatGate()===true&&typeof sdk.rpc==='function'){
  try{chat=bindChat({client:{...client,rpc:sdk.rpc.bind(sdk)},ownerId:user.id,sessionValid:()=>!stopped&&readAccess()?.token===access.token});}catch{/* Chat remains closed; status sync continues. */}
 }
 function stop(){
  if(stopped)return;stopped=true;
  for(const fn of listeners)fn('SIGNED_OUT',null);
  chat?.stop();binding.stop();listeners.clear();
  void sdk.removeAllChannels?.();
 }
 return {status:'connected-candidate',stop,check:()=>{if(readAccess()?.token!==access.token)stop();return !stopped}};
}
// No automatic connections until deployment has explicitly enabled the cost gate.
if(typeof document!=='undefined'&&document.querySelector('meta[name="sho-mc-realtime"][content="enabled"]')){
 const config=window.HH_CENTRAL_VAULT;
 const gate=()=>document.querySelector('meta[name="sho-mc-realtime"][content="enabled"]')!==null;
 const readAccess=()=>readVaultAccess(window.sessionStorage,window.localStorage);
 let active=null,starting=false;
 async function start(){
  if(starting||active||document.hidden||config?.supabaseUrl?.replace(/\/$/,'')!==BASE||typeof config.publishableKey!=='string')return;
  starting=true;
  try{
   const result=await activateRealtime({gate,readAccess,chatGate:()=>document.querySelector('meta[name="sho-mc-chat"][content="enabled"]')!==null,
    verifyUser:async token=>{
     const r=await fetch(BASE+'/auth/v1/user',{headers:{apikey:config.publishableKey,Authorization:'Bearer '+token},cache:'no-store',redirect:'error'});
     if(!r.ok)return null;
     const user=await r.json();if(!user?.id||user.is_anonymous===true)return null;
     const allowed=await fetch(BASE+'/rest/v1/sho_mc_realtime_events?select=mission_id&limit=1',{headers:{apikey:config.publishableKey,Authorization:'Bearer '+token},cache:'no-store',redirect:'error'});
     if(!allowed.ok)return null;const rows=await allowed.json();
     return Array.isArray(rows)&&rows.length>0?user:null;
    },
    createSDK:async token=>{
     const lib=await loadSDK();
     const sdk=lib.createClient(BASE,config.publishableKey,{accessToken:async()=>{if(readAccess()?.token!==token)throw Error('SESSION_CHANGED');return token},auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
     await sdk.realtime.setAuth(token);return sdk;
    }
   });
   if(result.status==='connected-candidate'){
    if(document.hidden||!result.check())result.stop();else active=result;
   }
  }catch{/* Existing polling remains authoritative. Never claim realtime from startup alone. */}
  finally{starting=false}
 }
 function stop(){active?.stop();active=null}
 function reconcile(){if(document.hidden){stop();return}if(active&&!active.check())stop();void start()}
 window.addEventListener('pagehide',stop);
 window.addEventListener('pageshow',reconcile);
 window.addEventListener('storage',reconcile);
 window.addEventListener('healthhub:central-auth-changed',reconcile);
 document.addEventListener('visibilitychange',reconcile);
 setInterval(()=>{if(active&&!active.check()){stop();void start()}},15000);
 void start();
}
