// Explicit, user-triggered recovery through the existing HH One Google PKCE
// bridge. Context detection is presentation only, never authentication.
// No credential import, widget lease promotion, sign-out or auth reset.
const AUTH_HOST='vhsrupphzcjkdrusonzh.supabase.co';
const REDIRECT='https://zsoltandmonika-cloud.github.io/berlet-app/healthhub/guardian/';
export function isShoNativeContext(w){
 try{if(w.sessionStorage?.getItem('hh-one-native-oauth-v1063')==='1')return true}catch{}
 const ua=String(w.navigator?.userAgent??'');
 return /\bAndroid\b/i.test(ua)&&/;\s*wv\)/i.test(ua);
}
export function nativeReauthEligible(code){return ['missing','expired','rejected','invalid'].includes(code)}
export function createShoNativeReauth({client,profile,currentProfile,isNative,readExisting,navigate}){
 let busy=false;
 const active=()=>['z','m'].includes(profile)&&currentProfile()===profile&&isNative()===true;
 return async()=>{
  if(busy||!active()||typeof client?.auth?.signInWithOAuth!=='function')return 'unavailable';
  busy=true;
  try{
   // A concurrent legitimate sign-in may have restored the session already.
   const existing=await readExisting(profile,{recover:true});
   if(!active())return 'unavailable';
   if(existing)return 'recovered';
   const {data,error}=await client.auth.signInWithOAuth({
    provider:'google',options:{redirectTo:REDIRECT,skipBrowserRedirect:true}
   });
   if(error||!active())return 'unavailable';
   const u=new URL(data?.url??'');
   const required={provider:'google',redirect_to:REDIRECT,code_challenge_method:'s256'};
   if(u.protocol!=='https:'||u.host!==AUTH_HOST||u.username||u.password||u.hash||
      u.pathname!=='/auth/v1/authorize'||Object.entries(required).some(([k,v])=>u.searchParams.getAll(k).length!==1||u.searchParams.get(k)!==v)||
      u.searchParams.getAll('code_challenge').length!==1||
      !/^[A-Za-z0-9_-]{43,128}$/.test(u.searchParams.get('code_challenge')??'')||
      [...u.searchParams.keys()].some(k=>/token|secret|verifier|password/i.test(k)))return 'unavailable';
   // Android validates the exact existing authorize route again; the verifier
   // remains in the SDK's app-private storage, not in this intent.
   navigate('healthhubconnect://auth-start?url='+encodeURIComponent(u.href));
   return 'launched';
  }catch{return 'unavailable'}finally{busy=false}
 };
}
