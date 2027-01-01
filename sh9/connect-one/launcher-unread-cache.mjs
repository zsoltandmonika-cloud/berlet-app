// Tab-scoped aggregate only. Never persist mail, account identifiers or tokens.
export const UNREAD_TTL_MS=300000;
const KEY='sho-connect-one-launcher-unread-v1';
const validProfile=p=>p==='m'||p==='z';
const validSession=s=>typeof s?.ownerId==='string'&&s.ownerId.length>0&&typeof s?.sessionId==='string'&&s.sessionId.length>0;
const validCount=n=>Number.isSafeInteger(n)&&n>=0;
export function clearLauncherUnread(storage,profile){
 if(!validProfile(profile))return;
 try{storage.removeItem(KEY+':'+profile)}catch{}
}
export function saveLauncherUnread(storage,profile,session,counts,expected,now=Date.now()){
 clearLauncherUnread(storage,profile);
 if(!validProfile(profile)||!validSession(session)||!Array.isArray(counts)||!validCount(expected)||counts.length!==expected||!counts.every(validCount)||!validCount(now))return false;
 const count=counts.reduce((a,b)=>a+b,0);if(!validCount(count))return false;
 try{storage.setItem(KEY+':'+profile,JSON.stringify({profile,ownerId:session.ownerId,sessionId:session.sessionId,count,at:now}));return true}catch{return false}
}
export function readLauncherUnread(storage,profile,session,now=Date.now()){
 if(!validProfile(profile)||!validSession(session)||!validCount(now))return null;
 try{
  const raw=storage.getItem(KEY+':'+profile);if(!raw||raw.length>1024)return null;
  const r=JSON.parse(raw);
  if(r.profile!==profile||r.ownerId!==session.ownerId||r.sessionId!==session.sessionId||!validCount(r.count)||!validCount(r.at)||now<r.at||now-r.at>=UNREAD_TTL_MS)return null;
  return {count:r.count,remainingMs:UNREAD_TTL_MS-(now-r.at)};
 }catch{return null}
}
export function unreadBadgeText(count){return validCount(count)&&count>0?(count>99?'99+':String(count)):''}
