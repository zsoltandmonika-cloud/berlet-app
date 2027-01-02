import test from 'node:test';
import assert from 'node:assert/strict';
import {createShoNativeReauth,isShoNativeContext,nativeReauthEligible} from './sho-native-session-recovery.mjs';
const redirect='https://zsoltandmonika-cloud.github.io/berlet-app/healthhub/guardian/';
const valid='https://vhsrupphzcjkdrusonzh.supabase.co/auth/v1/authorize?'+new URLSearchParams({provider:'google',redirect_to:redirect,code_challenge_method:'s256',code_challenge:'a'.repeat(43)});
function fixture({owner='z',native=true,url=valid,existing=null,change=false}={}){
 let current=owner;const calls=[],nav=[];
 const start=createShoNativeReauth({profile:owner,currentProfile:()=>current,isNative:()=>native,readExisting:async(p,o)=>{calls.push(['read',p,o]);return existing},navigate:u=>nav.push(u),client:{auth:{signInWithOAuth:async o=>{calls.push(['oauth',o]);if(change)current=owner==='z'?'m':'z';return {data:{url}}}}}});
 return {start,calls,nav};
}
test('native presentation is not an entitlement; normal browser is not sent to native login',async()=>{
 assert.equal(isShoNativeContext({navigator:{userAgent:'Mozilla/5.0 (Linux; Android 15; SM-S928B; wv) AppleWebKit/537.36'}}),true);
 assert.equal(isShoNativeContext({navigator:{userAgent:'Mozilla/5.0 (Linux; Android 15) Chrome/140 Mobile'}}),false);
 assert.equal(isShoNativeContext({sessionStorage:{getItem:()=> '1'}}),true);
 const f=fixture({native:false});assert.equal(await f.start(),'unavailable');assert.deepEqual(f.calls,[]);assert.deepEqual(f.nav,[]);
});
for(const owner of ['z','m'])test(owner+' uses the existing exact Google PKCE route only on explicit action',async()=>{
 const f=fixture({owner});assert.deepEqual(f.calls,[]);assert.deepEqual(f.nav,[]);
 assert.equal(await f.start(),'launched');assert.equal(f.calls[0][1],owner);
 assert.deepEqual(f.calls[1][1],{provider:'google',options:{redirectTo:redirect,skipBrowserRedirect:true}});
 assert.equal(f.nav.length,1);const native=new URL(f.nav[0]);assert.equal(native.hostname,'auth-start');assert.equal(native.searchParams.get('url'),valid);
});
test('recover already-existing session without starting OAuth',async()=>{
 const f=fixture({existing:{sessionId:'fixture'}});assert.equal(await f.start(),'recovered');assert.equal(f.calls.length,1);assert.deepEqual(f.nav,[]);
});
test('reject other origin, path, provider, redirect, non-PKCE, duplicate fields and credentials',async()=>{
 for(const url of [valid.replace('https:','http:'),valid.replace('.supabase.co','.supabase.co.evil.example'),valid.replace('/authorize?','/token?'),valid.replace('provider=google','provider=github'),valid.replace('s256','plain'),valid+'&provider=google',valid+'&access_token=secret',valid+'#fragment',valid.replace('https://','https://user:pass@')]){
  const f=fixture({url});assert.equal(await f.start(),'unavailable');assert.deepEqual(f.nav,[]);
 }
});
test('profile change cannot launch login; double tap launches only once',async()=>{
 const switched=fixture({change:true});assert.equal(await switched.start(),'unavailable');assert.deepEqual(switched.nav,[]);
 const f=fixture();assert.deepEqual(await Promise.all([f.start(),f.start()]),['launched','unavailable']);assert.equal(f.nav.length,1);
});
test('temporary failures and profile changes cannot expose a reauth action',()=>{
 for(const c of ['missing','expired','rejected','invalid'])assert.equal(nativeReauthEligible(c),true);
 for(const c of ['temporary','changed',null])assert.equal(nativeReauthEligible(c),false);
});
