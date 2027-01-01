import {test} from 'node:test';
import assert from 'node:assert/strict';
import {COMPOSE_VERSION,makeComposeRequest,canonicalComposeRequest,checkComposeResponse,reviewComposeDraft} from './mail-smart-compose.mjs';
const requestId='cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const input={requestId,instruction:'Write a polite thank you note.',language:'en',tone:'warm',length:'brief',preview:null};
const request=makeComposeRequest(input);
test('new mail request is separate from reply and includes only explicitly supplied drafting fields',()=>{
 assert.equal(request.version,COMPOSE_VERSION);assert.equal(request.operation,'generate');
 assert.deepEqual(canonicalComposeRequest(request),request);
 for(const key of ['sender','to','subject','messageId','folder','body','signature','attachments','ownerId','accessToken','untrusted']){
  assert.throws(()=>makeComposeRequest({...input,[key]:'private'}),/invalid_request/);
  assert.throws(()=>canonicalComposeRequest({...request,[key]:'private'}),/invalid_request/);
 }
 assert.throws(()=>canonicalComposeRequest({...request,operation:'refine'}),/invalid_request/);
 assert.equal(makeComposeRequest({...input,preview:'Thank you for your help.'}).operation,'refine');
});
test('reviewed prompt-only privacy policy and bounded inputs',()=>{
 for(const instruction of ['Contact someone@example.test','A'.repeat(1201),'My password is xyz','Use 123456789','\0bad','   '])assert.throws(()=>makeComposeRequest({...input,instruction}));
 assert.throws(()=>makeComposeRequest({...input,preview:'Email abc@example.test'}));
 assert.throws(()=>makeComposeRequest({...input,preview:'a'.repeat(2001)}));
 assert.throws(()=>makeComposeRequest({...input,language:'other'}));
});
test('draft review uses user instruction only; no fabricated facts, headers or URLs',()=>{
 const response={version:COMPOSE_VERSION,requestId,draft:'Thank you for your help.',missingFacts:[]};
 assert.equal(checkComposeResponse(response,request).draft,response.draft);
 assert.throws(()=>checkComposeResponse({...response,requestId:'another'},request));
 assert.throws(()=>checkComposeResponse({...response,recipient:'private'},request));
 assert.throws(()=>checkComposeResponse({...response,missingFacts:['other']},request));
 assert.throws(()=>reviewComposeDraft('Thank you for your help on Friday.',request),/unsupported_fact/);
 assert.throws(()=>reviewComposeDraft('I will pay 500 dollars.',request),/unsupported_commitment|unsupported_fact/);
 assert.throws(()=>reviewComposeDraft('To: somebody',request),/unsafe_content/);
 assert.throws(()=>reviewComposeDraft('See https://example.test',request),/unsafe_content/);
});
