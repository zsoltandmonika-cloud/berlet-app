import test from 'node:test';
import assert from 'node:assert/strict';
import {createSmartAnswerHttp} from './smart-answer-http.mjs';
import {makeRequest,VERSION} from '../../connect-one/mail-assisted-reply-v1.mjs';
const origin='https://connect.invalid',url='https://runtime.invalid/connect-one/v1/smart-answer';
const request=makeRequest({requestId:'dddddddd-dddd-4ddd-8ddd-dddddddddddd',message:'Please send the agenda.',instruction:'Ask for the agenda.',language:'en',tone:'neutral',length:'brief'});
const wire={version:VERSION,requestId:request.requestId,draft:'Could you send the agenda?',missingFacts:[]};
function fixture({enabled=true,busy=false,limited=false,malformed=false}={}){
 let calls=0,passed=0;
 const handle=createSmartAnswerHttp({enabled,allowedOrigin:origin,rateLimit:async x=>{assert.equal(x.operation,'smart-answer');return !limited},existingHandler:async()=>{passed++;return Response.json({existing:true})},
 answer:async x=>{calls++;assert.equal(x.session.accessToken,'fixture.jwt');assert.deepEqual(Object.keys(x.body).sort(),['deadline','request','selection']);assert.equal(x.body.selection.profile,'z');return busy?{ok:false,code:'busy'}:{ok:true,response:malformed?{...wire,send:true}:wire}}});
 const run=({where=url,method='POST',from=origin,auth='Bearer fixture.jwt',patch={},raw}={})=>handle(new Request(where,{method,headers:{Origin:from,Authorization:auth,'Content-Type':'application/json'},...(method==='POST'?{body:raw??JSON.stringify({profile:'z',selection:{profile:'z'},request,deadline:Date.now()+14000,...patch})}:{})}));
 return {run,calls:()=>calls,passed:()=>passed};
}
test('exact new HTTP route, authenticated session, no-store, exact draft response, existing routes unaffected',async()=>{
 const x=fixture();const r=await x.run();assert.equal(r.status,200);assert.deepEqual(await r.json(),{ok:true,response:wire});assert.match(r.headers.get('Cache-Control'),/no-store/);
 assert.equal((await x.run({where:'https://runtime.invalid/connect-one/v1/snapshot'})).status,200);assert.equal(x.passed(),1);assert.equal(x.calls(),1);
});
test('disabled, foreign origin, no authorization, wrong profile, oversized or unknown fields fail before service',async()=>{
 const d=fixture({enabled:false});assert.equal((await d.run()).status,503);assert.equal(d.calls(),0);
 const x=fixture();
 for(const [input,status] of [[{from:'https://other.invalid'},403],[{auth:''},401],[{patch:{profile:'m'}},400],[{patch:{extra:true}},400],[{raw:' '.repeat(65537)},400],[{where:url+'?x=1'},404],[{method:'GET'},405]])assert.equal((await x.run(input)).status,status);
 assert.equal((await x.run({method:'OPTIONS'})).status,204);assert.equal(x.calls(),0);
});
test('busy, rate limit and malformed output do not retry or expose provider errors',async()=>{
 for(const [option,status,calls] of [[{busy:true},409,1],[{limited:true},429,0],[{malformed:true},502,1]]){
  const x=fixture(option);assert.equal((await x.run()).status,status);assert.equal(x.calls(),calls);
 }
});
