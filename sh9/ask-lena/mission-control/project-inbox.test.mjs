import test from 'node:test';
import assert from 'node:assert/strict';
import {projectApi,readProjectAccess,fetchProjectInbox} from './project-inbox.mjs';
const a={token:'synthetic-owner-jwt-1234567890',expiresAt:200000};
const config={supabaseUrl:projectApi,publishableKey:'public-test'};
const scope={requestId:'MC-SEARCH-001',project:'SHO',name:'Search project',objective:'Multi-file work',repository:'zsoltandmonika-cloud/berlet-app',extraBudgetHuf:0,milestones:[{id:'M1',name:'Baseline',acceptance:'Evidence'}]};
const row={request_id:scope.requestId,scope,scope_sha256:'a'.repeat(64),state:'draft',revision:0,status_note:'PROJECT_EXECUTOR_NOT_CONNECTED'};
test('private project inbox never sends owner token to any other origin or with expired access',async()=>{
 let n=0;
 const fetcher=async(url,o)=>{n++;assert.equal(new URL(url).origin,projectApi);assert.equal(o.headers.Authorization,'Bearer '+a.token);assert.equal(o.credentials,'omit');assert.equal(o.redirect,'error');return new Response(JSON.stringify([row]))};
 assert.deepEqual(await fetchProjectInbox({access:a,config:{...config,supabaseUrl:'https://evil.example'},fetcher,now:0}),{state:'unavailable',rows:[]});
 assert.deepEqual(await fetchProjectInbox({access:a,config,fetcher,now:199999}),{state:'login-required',rows:[]});
 assert.equal(n,0);const r=await fetchProjectInbox({access:a,config,fetcher,now:0});assert.equal(r.rows[0].state,'draft');assert.equal(n,1);
});
test('no fabricated project rows, auth errors and malformed registry rejected',async()=>{
 const get=async body=>new Response(JSON.stringify(body));
 assert.deepEqual(await fetchProjectInbox({access:a,config,fetcher:()=>get([]),now:0}),{state:'ready',rows:[]});
 assert.deepEqual(await fetchProjectInbox({access:a,config,fetcher:()=>new Response('{}',{status:403}),now:0}),{state:'login-required',rows:[]});
 await assert.rejects(fetchProjectInbox({access:a,config,fetcher:()=>get([{...row,scope:{...scope,extraBudgetHuf:1}}]),now:0}),/PROTOCOL_INVALID/);
});
test('trusted device opt-in only, no refresh or session copy',()=>{
 const s={getItem:()=>null},v=JSON.stringify({access_token:a.token,expires_at:200});
 assert.equal(readProjectAccess(s,{getItem:k=>k.includes('trusted-device')?'no':v},0),null);
 assert.equal(readProjectAccess(s,{getItem:k=>k.includes('trusted-device')?'yes':v},0).token,a.token);
});
