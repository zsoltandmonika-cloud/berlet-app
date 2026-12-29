// One transport chunk, not a document-length limit.
export const MAX_READBACK_CHARS=260;
export function normalizeReadback(text){return typeof text==='string'?text.normalize('NFC').replace(/\s+/gu,' ').trim():''}
export function readbackText(text){
 if(typeof text!=='string'||text.length>MAX_READBACK_CHARS||/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/u.test(text))throw Error('invalid_readback_text');
 const t=normalizeReadback(text);if(!t||t.length>MAX_READBACK_CHARS)throw Error('invalid_readback_text');return t;
}
export function matchesReadback(expected,actual){return normalizeReadback(expected)===normalizeReadback(actual)}
export function validateReadbackRequest(x){
 if(!x||typeof x!=='object'||Array.isArray(x)||x.profile!=='z'||x.action!=='readback'||Object.keys(x).length!==4||typeof x.requestId!=='string'||!(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i).test(x.requestId))throw Error('invalid_request');
 return {profile:'z',action:'readback',text:readbackText(x.text),requestId:x.requestId};
}
export function creditGate(x,now){
 const fresh=Date.parse(x?.checkedAt||'');
 return x?.creditStatus==='ESTIMATED'&&Number.isSafeInteger(x?.estimatedRemainingNano)&&x.estimatedRemainingNano>=250000000&&Number.isFinite(now)&&Number.isFinite(fresh)&&Math.abs(now-fresh)<=600000;
}
