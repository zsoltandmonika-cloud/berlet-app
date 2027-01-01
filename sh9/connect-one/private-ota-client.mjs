const API='https://sho-connect-one.duckdns.org/connect-one/v1/private-ota-ticket';
const UUID=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i,HASH=/^[a-f0-9]{64}$/,SECRET=/^[A-Za-z0-9_-]{43}$/;
const fields=(x,names)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).sort().join(',')===names;
export function projectPrivateOtaOffer(x,profile){
 if(!fields(x,'installedCode,profile,proofHash,request')||!UUID.test(x.request??'')||!['z','m'].includes(profile)||x.profile!==profile||!HASH.test(x.proofHash??'')||!Number.isSafeInteger(x.installedCode)||x.installedCode<75)return null;
 return Object.freeze({request:x.request,profile,proofHash:x.proofHash,installedCode:x.installedCode});
}
export function projectPrivateOtaTicket(x,offer,now){
 if(!fields(x,'applicationId,expiresAt,sha256,size,ticket,version,versionCode')||x.applicationId!=='hu.zsoltmonika.healthhubbridge'||!SECRET.test(x.ticket??'')||!HASH.test(x.sha256??'')||typeof x.version!=='string'||!/^\d+\.\d+\.\d+$/.test(x.version)||!Number.isSafeInteger(x.versionCode)||x.versionCode<=offer.installedCode||!Number.isSafeInteger(x.size)||x.size<10000||x.size>120*1024*1024||!Number.isSafeInteger(x.expiresAt)||x.expiresAt<=now||x.expiresAt>now+70000)return null;
 return Object.freeze({...x});
}
export async function requestPrivateOtaTicket({offer,session,signal,fetcher=globalThis.fetch}){
 if(!offer||typeof session?.accessToken!=='string'||!/^[-A-Za-z0-9_]+\.[-A-Za-z0-9_]+\.[-A-Za-z0-9_]+$/.test(session.accessToken)||session.accessToken.length>16384||signal?.aborted)throw Error('authentication_required');
 const r=await fetcher(API,{method:'POST',headers:{Authorization:'Bearer '+session.accessToken,'Content-Type':'application/json',Accept:'application/json'},body:JSON.stringify({profile:offer.profile,proofHash:offer.proofHash,installedCode:offer.installedCode}),cache:'no-store',credentials:'omit',redirect:'error',signal});
 if(!r.ok||signal?.aborted)throw Error('private_ota_unavailable');
 const text=await r.text();if(text.length>4096)throw Error('private_ota_unavailable');
 return JSON.parse(text);
}
