import {test} from 'node:test';
import assert from 'node:assert/strict';
import {LIVE_CONFIG} from './live-config.mjs';
import {createReplyGateway, pilotEnabled} from './mail-reply-gateway.mjs';

const config = {...LIVE_CONFIG, mailAssistedReplyEnabled:true};
const original = {profile:'z',ownerId:crypto.randomUUID(),sessionId:crypto.randomUUID(),
  provider:'outlook',connectionId:crypto.randomUUID(),folder:'inbox',messageId:'synthetic',
  sender:'owner@example.test',targets:['reply@example.test']};
const input = {message:'Hello?',instruction:'Ask for details.',tone:'neutral',language:'auto',length:'standard'};
const response = ({version,requestId}) => ({version,requestId,draft:'Could you clarify?',missingFacts:[]});
function fixture(overrides={}, options={}) {
  const calls = [], auth = [], controller = new AbortController();
  const live = structuredClone(original);
  const gateway = createReplyGateway({config, currentBinding:()=>live, authorize:context => {
    auth.push(context);
    return {...context,draftOnly:true,permitted:true,generationEntitled:true,budgetAuthorized:true,maxCostFt:0,
      paidFallback:false,retries:0,generate:(request,signal)=>{calls.push({request,signal});return response(request)},...overrides};
  },...options});
  return {live,calls,auth,gateway,controller,run:()=>gateway.generate(input,controller.signal)};
}
test('deployment off, Zsolt pilot first, Mónika requires acceptance and separate opt-in', async () => {
  assert.equal(pilotEnabled(LIVE_CONFIG,'z'),false);
  assert.equal(pilotEnabled(config,'z'),true);
  assert.equal(pilotEnabled(config,'m'),false);
  const both = {...config,mailAssistedReplyMonikaOptIn:true};
  assert.equal(pilotEnabled(both,'m'),false);
  assert.equal(pilotEnabled({...both,mailAssistedReplyZsoltAccepted:true},'m'),true);
  const f = fixture({}, {config:LIVE_CONFIG});
  await assert.rejects(f.run(),/unavailable/);
  assert.equal(f.auth.length,0);
  await assert.rejects(fixture({}, {authorize:undefined}).run(),/unavailable/);
});
test('authorization sees binding only, single generation sees content only', async () => {
  const f = fixture();
  assert.equal((await f.run()).draft,'Could you clarify?');
  assert.equal(f.calls.length,1);
  assert.deepEqual(Object.keys(f.auth[0]),['version','requestId','binding','signal']);
  const request = f.calls[0].request;
  assert.equal(request.untrusted.message,input.message);
  assert.doesNotMatch(JSON.stringify(request), /example.test|synthetic|ownerId|sessionId|connectionId|target|sender/);
});
test('deny unsupported, unknown or paid grants before generation', async () => {
  for (const delta of [{permitted:false},{draftOnly:false},{generationEntitled:undefined},{budgetAuthorized:false},
    {maxCostFt:1},{maxCostFt:null},{paidFallback:true},{retries:1},{requestId:'old'},{version:'other'}]) {
    const f = fixture(delta);
    await assert.rejects(f.run());
    assert.equal(f.calls.length,0);
  }
});
test('no account, session, profile, message, folder, sender or recipient crossover', async () => {
  for (const change of [{profile:'m'},{sessionId:crypto.randomUUID()},{ownerId:crypto.randomUUID()},
    {connectionId:crypto.randomUUID()},{provider:'m365'},{messageId:'old'},{folder:'sentitems'},
    {sender:'someone@example.test'},{targets:['different@example.test']}]) {
    const f = fixture({binding:{...original,...change}});
    await assert.rejects(f.run(),/reply_mismatch/);
    assert.equal(f.calls.length,0);
    const stale = fixture({generate:r=>{Object.assign(stale.live,change);return response(r)}});
    await assert.rejects(stale.run(),/reply_mismatch/);
  }
});
test('timeouts cover authorization and generation, including non-cooperative adapters', async () => {
  const stalled = () => new Promise(()=>{});
  const f = fixture({generate:stalled},{timeoutMs:10});
  await assert.rejects(f.run(),/timeout/);
  assert.equal(f.auth[0].signal.aborted,true);
  let resolve;
  const late = fixture({}, {timeoutMs:10,authorize:()=>new Promise(done=>{resolve=done})});
  await assert.rejects(late.run(),/timeout/);
  resolve(null);
  assert.equal(late.calls.length,0);
});
test('cancel and concurrent gestures cannot submit a second request', async () => {
  const f = fixture({generate:()=>new Promise(()=>{})});
  const first = f.run();
  await assert.rejects(f.run(),/busy/);
  f.controller.abort();
  await assert.rejects(first,/cancelled/);
  await assert.rejects(f.run(),/cancelled/);
  assert.equal(f.auth.length,1);
  assert.equal(f.auth[0].signal.aborted,true);
});
test('no retry, no raw error leakage, malformed output rejected', async () => {
  for (const generate of [()=>{throw Error('private text')},r=>({...response(r),send:true})]) {
    const f = fixture({generate});
    await assert.rejects(f.run(),/^Error: unavailable$/);
    assert.equal(f.auth.length,1);
  }
});
