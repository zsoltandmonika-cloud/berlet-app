import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createPrivateBrandSession} from './private-brand-vault-session-v1.mjs';
const a={profile:'m',ownerId:'owner',sessionId:'session-a'},b={...a,profile:'z',sessionId:'session-b'};
const bytes=Uint8Array.from([137,80,78,71,13,10,26,10,0,0,0,13,73,72,68,82,0,0,0,64,0,0,0,64]);
const hash=createHash('sha256').update(bytes).digest('hex');
const entry={key:'fixture',domains:['example.com'],assetId:hash,sha256:hash,mime:'image/png',byteLength:bytes.length,width:64,height:64};
const manifest={schemaVersion:1,revision:'a'.repeat(64),entries:[entry]};
function fixture(overrides={}){
 let scope=a,n=0;const revoked=[];
 const session=createPrivateBrandSession({currentScope:()=>scope,loadAsset:async()=>({mime:'image/png',bytes}),decodeImage:async()=>({width:64,height:64}),digest:async data=>createHash('sha256').update(data).digest(),createUrl:()=> 'blob:fixture-'+(++n),revokeUrl:u=>revoked.push(u),...overrides});
 return {session,revoked,change:s=>scope=s};
}
test('validated assets activate atomically with exact domain and clear on profile switch',async()=>{
 const f=fixture();assert.equal(f.session.lookup('example.com'),null);assert.equal(await f.session.install(manifest,a),true);assert.equal(f.session.lookup('EXAMPLE.COM').src,'blob:fixture-1');assert.equal(f.session.lookup('example.com.evil.test'),null);f.change(b);assert.equal(f.session.lookup('example.com'),null);assert.deepEqual(f.revoked,['blob:fixture-1']);
});
test('tampered bytes, MIME, length and decode dimensions fail closed',async()=>{
 for(const bad of [{loadAsset:async()=>({mime:'image/png',bytes:Uint8Array.from(bytes,v=>v^1)})},{loadAsset:async()=>({mime:'image/webp',bytes})},{loadAsset:async()=>({mime:'image/png',bytes:bytes.slice(1)})},{decodeImage:async()=>({width:128,height:64})}]){
  const f=fixture(bad);assert.equal(await f.session.install(manifest,a),false);assert.equal(f.session.lookup('example.com'),null);
 }
 const tampered=bytes.slice();tampered[23]^=1;const f=fixture({loadAsset:async()=>({mime:'image/png',bytes:tampered})});assert.equal(await f.session.install(manifest,a),false);
});
test('built-in domain collisions and incorrect session do not load assets',async()=>{
 let calls=0;const f=fixture({reservedDomains:['example.com'],loadAsset:async()=>{calls++;return {mime:'image/png',bytes}}});assert.equal(await f.session.install(manifest,a),false);assert.equal(await f.session.install(manifest,b),false);assert.equal(calls,0);
});
test('late response after clear cannot reactivate catalog',async()=>{
 let finish;const f=fixture({loadAsset:()=>new Promise(r=>finish=r)});const p=f.session.install(manifest,a);f.session.clear();finish({mime:'image/png',bytes});assert.equal(await p,false);assert.equal(f.session.lookup('example.com'),null);
});
test('revokes previous revision and rejects failed replacement',async()=>{
 const f=fixture();assert.equal(await f.session.install(manifest,a),true);assert.equal(await f.session.install({...manifest,schemaVersion:9},a),false);assert.deepEqual(f.revoked,['blob:fixture-1']);assert.equal(f.session.lookup('example.com'),null);
});
test('a late decode after a new successful install cannot revoke current revision',async()=>{
 let finish,first=true;const f=fixture({decodeImage:()=>first?(first=false,new Promise(r=>finish=r)):Promise.resolve({width:64,height:64})});
 const old=f.session.install(manifest,a);while(!finish)await Promise.resolve();assert.equal(await f.session.install(manifest,a),true);finish({width:64,height:64});assert.equal(await old,false);assert.equal(f.session.lookup('example.com').src,'blob:fixture-1');assert.deepEqual(f.revoked,[]);
});
