import test from 'node:test';
import assert from 'node:assert/strict';
import {EventEmitter} from 'node:events';
import {PassThrough,Writable} from 'node:stream';
import {inspectTransport,summarizeAccount} from './codex-account-probe.mjs';
test('redacted account observation never enables inference',()=>{const r=summarizeAccount({account:{type:'chatgpt',planType:'plus',email:'synthetic@example.test',token:'secret'}});assert.equal(r.localAccountDetected,true);assert.equal(r.executionEnabled,false);assert.equal(r.zeroExtraCostVerified,false);assert.ok(!JSON.stringify(r).includes('synthetic@example'));assert.ok(!JSON.stringify(r).includes('secret'))});
test('API key and missing account denied',()=>{assert.equal(summarizeAccount({account:{type:'apiKey'}}).reason,'NON_CHATGPT_ACCOUNT');assert.equal(summarizeAccount({account:null}).reason,'NO_ACCOUNT')});
function transport(reply){
 const c=new EventEmitter(),sent=[];c.stdout=new PassThrough();c.stderr=new PassThrough();c.kill=()=>{};c.stdin=new Writable({write(chunk,enc,done){const m=JSON.parse(chunk.toString());sent.push(m);done();queueMicrotask(()=>{if(m.id===1)c.stdout.write(JSON.stringify({id:1,result:{}})+'\n');if(m.id===2)c.stdout.write(JSON.stringify(reply)+'\n')})}});return {c,sent}
}
test('only documented read-only handshake is sent',async()=>{const {c,sent}=transport({id:2,result:{account:{type:'chatgpt',planType:'plus'}}});const r=await inspectTransport(c);assert.equal(r.localAccountDetected,true);assert.deepEqual(sent.map(x=>x.method),['initialize','initialized','account/read']);assert.deepEqual(sent[2].params,{refreshToken:false});assert.equal(r.liveTestPassed,false)});
test('unexpected server request is not answered or executed',async()=>{const {c,sent}=transport({id:55,method:'item/commandExecution/requestApproval',params:{}});const r=await inspectTransport(c);assert.equal(r.reason,'UNEXPECTED_SERVER_REQUEST');assert.equal(sent.length,3)});
test('RPC error details are redacted',async()=>{const {c}=transport({id:2,error:{message:'private credential'}});const r=await inspectTransport(c);assert.equal(r.reason,'ACCOUNT_READ_FAILED');assert.ok(!JSON.stringify(r).includes('private credential'))});
