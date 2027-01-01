import test from 'node:test';
import assert from 'node:assert/strict';
import {saveLauncherUnread,readLauncherUnread,clearLauncherUnread,unreadBadgeText,UNREAD_TTL_MS} from './launcher-unread-cache.mjs';
function storage(){const m=new Map();return {getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v),removeItem:k=>m.delete(k)}}
const session={ownerId:'owner',sessionId:'session',accessToken:'not-to-be-stored'};
test('only complete nonnegative counts, cap presentation, zero hidden',()=>{
 const s=storage();assert.equal(saveLauncherUnread(s,'m',session,[1,99,5],3,1000),true);
 assert.equal(readLauncherUnread(s,'m',session,1001).count,105);
 assert.equal(unreadBadgeText(105),'99+');assert.equal(unreadBadgeText(99),'99');assert.equal(unreadBadgeText(0),'');
 assert.equal(saveLauncherUnread(s,'m',session,[3],2,1000),false);assert.equal(readLauncherUnread(s,'m',session,1001),null);
 assert.equal(saveLauncherUnread(s,'m',session,[0],1,1000),true);assert.equal(readLauncherUnread(s,'m',session,1001).count,0);
 assert.equal(saveLauncherUnread(s,'m',session,[Number.MAX_SAFE_INTEGER,1],2,1000),false);
});
test('profiles, owners, sessions, clock skew and expiry fail closed',()=>{
 const s=storage();saveLauncherUnread(s,'m',session,[7],1,1000);saveLauncherUnread(s,'z',session,[2],1,1000);
 assert.equal(readLauncherUnread(s,'z',session,1001).count,2);
 assert.equal(readLauncherUnread(s,'m',{...session,ownerId:'other'},1001),null);
 assert.equal(readLauncherUnread(s,'m',{...session,sessionId:'other'},1001),null);
 assert.equal(readLauncherUnread(s,'m',session,999),null);
 assert.equal(readLauncherUnread(s,'m',session,1000+UNREAD_TTL_MS),null);
 clearLauncherUnread(s,'m');assert.equal(readLauncherUnread(s,'m',session,1001),null);
 assert.equal(readLauncherUnread(s,'z',session,1001).count,2);
});
test('blocked storage and corrupt record do not affect launcher',()=>{
 const s=storage();s.setItem('sho-connect-one-launcher-unread-v1:m','bad json');
 assert.equal(readLauncherUnread(s,'m',session,1001),null);
 assert.equal(readLauncherUnread(null,'m',session,1001),null);
 assert.equal(saveLauncherUnread(null,'m',session,[1],1,1000),false);
});
