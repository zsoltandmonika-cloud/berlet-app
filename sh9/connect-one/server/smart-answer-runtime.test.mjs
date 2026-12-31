import test from 'node:test';
import assert from 'node:assert/strict';
import {mountSmartAnswer} from './smart-answer-runtime.mjs';
const origin='https://sho.invalid',url='https://runtime.invalid/connect-one/v1/smart-answer';
const request=(path=url)=>new Request(path,{method:'POST',headers:{Origin:origin,Authorization:'Bearer fixture.jwt','Content-Type':'application/json'},body:'{}'});
test('hosted-start mount defaults to inactive, does not call mail, auth, policy, AI or limiter',async()=>{
 let old=0;const fail=()=>assert.fail('unexpected activation');
 const handle=mountSmartAnswer({existingHandler:async()=>{old++;return Response.json({existing:true})},allowedOrigin:origin,rateLimit:fail,service:{snapshot:fail},authorizeProfile:fail});
 const r=await handle(request());assert.equal(r.status,503);assert.deepEqual(await r.json(),{ok:false,code:'unavailable'});
 const x=await handle(request('https://runtime.invalid/connect-one/v1/snapshot'));assert.deepEqual(await x.json(),{existing:true});assert.equal(old,1);
});
test('partial server configuration cannot activate the mounted route',async()=>{
 const handle=mountSmartAnswer({existingHandler:()=>assert.fail(),allowedOrigin:origin,rateLimit:()=>assert.fail(),service:{snapshot:()=>assert.fail()},authorizeProfile:()=>assert.fail(),serverOptions:{enabled:true}});
 assert.equal((await handle(request())).status,503);
});
