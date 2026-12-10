/* One-shot explicit route selection from a Studio image. No localStorage writes. */
const key="sho-studio-route-select-v1";
export function makeRouteSelection(storage,profile,id,now=Date.now(),nonce=crypto.randomUUID()){
 if(!["monika","zsolt"].includes(profile)||!/^[\w-]{1,90}$/.test(id))throw Error("Invalid route");
 const intent={profile,id,now,nonce};storage.setItem(key,JSON.stringify(intent));return nonce;
}
export function consumeRouteSelection(storage,profile,id,nonce,now=Date.now()){
 if(!nonce)return false;
 try{const x=JSON.parse(storage.getItem(key)||"null");if(!x||x.nonce!==nonce)return false;
 storage.removeItem(key);return x.profile===profile&&x.id===id&&Number.isFinite(x.now)&&now>=x.now&&now-x.now<120000;
 }catch(_){return false}
}
