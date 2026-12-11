import {validateHeroPack} from "./studio-private-heroes-v1.mjs";
const AUTH_KEY="hh-guardian-family-auth-v785";
export async function centralHeroPack(api){
 if(!api?.auth)return null;
 const {data:s,error:se}=await api.auth.getSession();if(se||!s?.session?.access_token)return null;
 const {data:u,error:ue}=await api.auth.getUser();if(ue||!u?.user?.id)return null;
 const {data,error}=await api.from("hh_studio_hero_pack_v1").select("payload").eq("pack_id","golden-v1").maybeSingle();
 if(error)throw Error("Központi HD képforrás nem elérhető.");
 if(!data?.payload)return null;
 const pack=validateHeroPack(data.payload),upgrade=data.payload.upgrade01;
 if(!upgrade)return pack;
 // All original images remain available. Only the two approved family cards change.
 try{return validateHeroPack({version:1,images:{...pack.images,"home-family":upgrade["home-family"],"family-home":upgrade["family-home"]}})}catch(_){return pack}
}
function script(src){return new Promise((resolve,reject)=>{const s=document.createElement("script");s.src=src;s.onload=resolve;s.onerror=()=>reject(Error("HD képforrás betöltési hiba."));document.head.append(s)})}
export async function loadCentralHeroes(){
 if(!localStorage.getItem(AUTH_KEY))return null;
 await script("../../central-vault/config.js?v=785-family-live-publishable");
 const cfg=window.HH_CENTRAL_VAULT;
 if(!cfg?.enabled||!cfg?.supabaseUrl||!cfg?.publishableKey)return null;
 if(!window.supabase?.createClient)await script("https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.57.2/dist/umd/supabase.min.js");
 const api=window.supabase.createClient(cfg.supabaseUrl,cfg.publishableKey,{auth:{storageKey:AUTH_KEY,persistSession:true,autoRefreshToken:true,detectSessionInUrl:false}});
 try{return await centralHeroPack(api)}finally{api.auth.stopAutoRefresh?.()}
}
