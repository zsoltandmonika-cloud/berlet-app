// Server-only popup callback page. Mount at the exact registered HTTPS callback URL.
// Configure runtime/proxy to redact query strings; never log code or state.
import {randomBytes} from 'node:crypto';
export function createOAuthCallbackPage({shoOrigin}){
 const u=new URL(shoOrigin);
 if(u.protocol!=='https:'||u.origin!==shoOrigin||u.username||u.password)throw Error('invalid_callback_origin');
 return function callbackPage(){
  const nonce=randomBytes(24).toString('base64url');
  const html='<!doctype html><html lang="hu"><head><meta charset="utf-8"><meta name="referrer" content="no-referrer"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Connect One</title></head><body><p id="status">Connect One · Visszatérés az alkalmazáshoz / Return to the app</p><script nonce="'+nonce+'">(()=>{const q=new URLSearchParams(location.search);history.replaceState(null,"",location.pathname);const state=q.get("state"),code=q.get("code"),error=q.get("error");if(!window.opener||!state||!/^[A-Za-z0-9_-]{43}$/.test(state)||q.getAll("state").length!==1){document.getElementById("status").textContent="Érvénytelen vagy megszakadt kapcsolat / Invalid or interrupted connection";return}const data={type:"sho-connect-one-oauth-v1",state};if(error==="access_denied"){data.error=error}else if(code&&code.length<=8192&&q.getAll("code").length===1&&!error){data.code=code}else{return}window.opener.postMessage(data,'+JSON.stringify(shoOrigin)+');window.close()})()</script></body></html>';
  return new Response(html,{status:200,headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store, private','Pragma':'no-cache','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'none'; script-src 'nonce-"+nonce+"'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'"}});
 };
}
