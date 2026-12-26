// Desktop/system browser popup handoff. No token, code or state persisted in browser storage.
// Native Android OAuth system-browser/deep-link flow remains separate.
export function consumeOAuthMessage(event,{popup,callbackOrigin,state}){
 if(!popup||event?.source!==popup||event.origin!==callbackOrigin)return null;
 const d=event.data;
 if(!d||d.type!=='sho-connect-one-oauth-v1'||d.state!==state||! /^[A-Za-z0-9_-]{43}$/.test(state??''))return null;
 if(d.error==='access_denied')return {error:'access_denied'};
 if(typeof d.code!=='string'||!d.code||d.code.length>8192)return null;
 return {code:d.code,state};
}
