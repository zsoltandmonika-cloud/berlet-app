import {BUDY_FOREGROUND_ENABLED,startBudyForeground} from './budy-mail-foreground-v1.mjs';
const profile=()=>{try{const p=localStorage.getItem('hh-profile');return ['z','m'].includes(p)?p:null}catch{return null}};
function script(src){return new Promise((resolve,reject)=>{const s=document.createElement('script');s.src=src;s.onload=resolve;s.onerror=()=>{s.remove();reject(Error('setup_failed'))};document.head.append(s)})}
function decodePayload(token){try{const segment=token.split('.')[1];return JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(segment.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0))))}catch{return null}}
let pending=null;
async function getClient(){
 if(!pending)pending=(async()=>{
  const [{LIVE_CONFIG},{createConnectOneClient},{createExistingShoSessionReader}]=await Promise.all([import('../connect-one/live-config.mjs'),import('../connect-one/live-client.mjs'),import('../connect-one/sho-session-reader.mjs')]);
  if(!window.HH_CENTRAL_VAULT?.enabled)await script('/berlet-app/healthhub/central-vault/config.js');
  if(!window.supabase?.createClient)await script('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.57.2/dist/umd/supabase.min.js');
  const cfg=window.HH_CENTRAL_VAULT;
  if(!cfg?.enabled||!cfg.supabaseUrl||!cfg.publishableKey||!window.supabase?.createClient)throw Error('setup_failed');
  const auth=window.supabase.createClient(cfg.supabaseUrl,cfg.publishableKey,{auth:{storageKey:'hh-guardian-family-auth-v785',persistSession:true,autoRefreshToken:false,detectSessionInUrl:false}});
  const getSession=createExistingShoSessionReader({client:auth,currentProfile:profile,decodePayload});
  return createConnectOneClient({...LIVE_CONFIG,getSession});
 })().catch(e=>{pending=null;throw e});
 return pending;
}
export function bootBudyEntry(){
 // Only the SH9 worker's scope is eligible. No HealthHub/out-of-scope
 // notification claims, no new auth requests before an actual mail relay.
 if(!BUDY_FOREGROUND_ENABLED||!location.pathname.startsWith('/berlet-app/sh9/')||location.pathname.endsWith('/connect-one/live.html')||window.__shoBudyForegroundV1)return;
 window.__shoBudyForegroundV1=true;
 startBudyForeground({profile,getClient});
}
