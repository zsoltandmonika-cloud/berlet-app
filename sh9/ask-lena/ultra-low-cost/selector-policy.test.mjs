import test from 'node:test';
import assert from 'node:assert/strict';
import {MODELS,selectMode,normalizeMode,reservePayload,actualCost,guardedCall,WEB_RESERVE} from './selector-policy.mjs';
test('Auto avoids expensive model on basic and city questions',()=>{
 assert.equal(selectMode('auto','Mi Kanada fővárosa?').model,MODELS.eco);
 assert.equal(selectMode('auto','Mit tudsz Edmontonról?',{research:true,complex:true}).model,MODELS.eco);
 assert.equal(selectMode('auto','Samsung termékek összehasonlítása',{product:true}).model,MODELS.balanced);
 assert.equal(selectMode('auto','Komplex IT architektúra elemzése').model,MODELS.pro);
});
test('all four manual modes honored, unknown mode rejected',()=>{
 for(const mode of ['eco','balanced','pro','max'])assert.equal(selectMode(mode,'Mi 2+2?').model,MODELS[mode]);
 assert.equal(normalizeMode('gpt-anything'),null);
 assert.throws(()=>selectMode('gpt-anything','x'));
});
const basic={model:MODELS.eco,input:'Mi 2+2?',store:false,service_tier:'default',max_output_tokens:1200};
test('cost formula uses correct rates and long context',()=>{
 assert.equal(actualCost({usage:{input_tokens:2000,output_tokens:800},output:[]},MODELS.eco),600000);
 assert.equal(actualCost({usage:{input_tokens:2000,output_tokens:800},output:[]},MODELS.max),48000000);
 assert.equal(actualCost({usage:{input_tokens:300000,output_tokens:1000},output:[]},MODELS.eco),60750000);
 assert.equal(actualCost({output:[]},MODELS.eco),null);
});
test('only Luna, one low/default search call; unknown tools blocked',()=>{
 const web={...basic,tools:[{type:'web_search',search_context_size:'low',return_token_budget:'default'}],max_tool_calls:1};
 assert.equal(reservePayload(web),WEB_RESERVE);
 assert.throws(()=>reservePayload({...web,max_tool_calls:2}));
 assert.throws(()=>reservePayload({...web,model:MODELS.pro}));
 assert.throws(()=>reservePayload({...basic,service_tier:'priority'}));
});
test('no invocation when reserve denies',async()=>{
 let calls=0;
 await assert.rejects(guardedCall({payload:basic,reserve:async()=>({ok:false}),settle:async()=>{throw Error('unexpected')},invoke:async()=>{calls++}}),/Cost Guard/);
 assert.equal(calls,0);
});
test('known usage settles exactly once and only one call',async()=>{
 let calls=0,settles=0;
 const r=await guardedCall({payload:basic,reserve:async()=>({ok:true,id:'1'}),invoke:async()=>{calls++;return {usage:{input_tokens:2000,output_tokens:800},output:[]}},settle:async(id,cost)=>{settles++;assert.equal(id,'1');assert.equal(cost,600000);return {ok:true,spent:cost}}});
 assert.equal(r.spent,600000);assert.equal(calls,1);assert.equal(settles,1);
});
test('uncertain request keeps reservation and never retries',async()=>{
 let calls=0,settles=0;
 await assert.rejects(guardedCall({payload:basic,reserve:async()=>({ok:true,id:'1'}),invoke:async()=>{calls++;throw Error('network')},settle:async()=>{settles++}}),/network/);
 assert.equal(calls,1);assert.equal(settles,0);
});
test('no usage means no release',async()=>{
 let settles=0;
 await assert.rejects(guardedCall({payload:basic,reserve:async()=>({ok:true,id:'1'}),invoke:async()=>({output:[]}),settle:async()=>{settles++}}),/elszámolás/);
 assert.equal(settles,0);
});
