import test from 'node:test';
import assert from 'node:assert/strict';
import {createPwaTransport} from './pwa-runtime-transport.mjs';
const runtime='https://sho-gateway.example.ts.net/',token='A'.repeat(43),calls=[];
test('private runtime API path, explicit login, memory bearer, no cookies or redirects',async()=>{
 const fetcher=async(url,options)=>{calls.push({url,options});return new Response(JSON.stringify(url.endsWith('/login')?{authenticated:true,sessionToken:token,mode:'personal-self-hosted-control'}:{ok:true}),{status:200})};
 const t=createPwaTransport({runtime,fetcher});
 await assert.rejects(t.request('/api/missions'),/OWNER_LOGIN_REQUIRED/);assert.equal(calls.length,0);
 await assert.rejects(t.request('/api/login',{tailnet:true}),/OWNER_LOGIN_REQUIRED/);
 assert.deepEqual(await t.request('/api/login',{tailnet:true,personalControl:true}),{authenticated:true});
 await t.request('/api/missions');assert.equal(calls[0].url,runtime+'pwa-api/login');assert.equal(calls[1].url,runtime+'pwa-api/missions');
 assert.equal(calls[1].options.headers.authorization,'Bearer '+token);assert.equal(calls[1].options.credentials,'omit');assert.equal(calls[1].options.redirect,'error');
 await assert.rejects(t.request('https://evil.example/'),/INVALID_CONTROL_PATH/);
 await t.request('/api/logout',{});await assert.rejects(t.request('/api/missions'),/OWNER_LOGIN_REQUIRED/);
});
test('auth denial invalidates session, network failure is not automatically replayed',async()=>{
 let n=0;const t=createPwaTransport({runtime,fetcher:async(url)=>{n++;if(url.endsWith('/login'))return new Response(JSON.stringify({authenticated:true,sessionToken:token,mode:'personal-self-hosted-control'}));return new Response('{"error":"PRIVATE_OWNER_ONLY"}',{status:403})}});
 await t.request('/api/login',{tailnet:true,personalControl:true});await assert.rejects(t.request('/api/missions'),/PRIVATE_OWNER_ONLY/);await assert.rejects(t.request('/api/missions'),/OWNER_LOGIN_REQUIRED/);assert.equal(n,2);
});

test('navigation releases scoped token without persisting it or replaying mission commands',async()=>{const calls=[];const t=createPwaTransport({runtime,fetcher:async(url,options)=>{calls.push({url,options});return new Response(JSON.stringify(url.endsWith('/login')?{authenticated:true,sessionToken:token,mode:'personal-self-hosted-control'}:{loggedOut:true}))}});await t.request('/api/login',{tailnet:true,personalControl:true});t.release();assert.equal(calls[1].url,runtime+'pwa-api/logout');assert.equal(calls[1].options.keepalive,true);assert.equal(calls[1].options.headers.authorization,'Bearer '+token);await assert.rejects(t.request('/api/missions'),/OWNER_LOGIN_REQUIRED/);t.release();assert.equal(calls.length,2)});
