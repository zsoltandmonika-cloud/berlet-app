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
const policy = {draftOnly:true,permitted:true,mailConsent:true,generationEntitled:true,budgetAuthorized:true,
  maxCostFt:0,creditUse:false,paidFallback:false,autoPurchase:false,autoReset:false,retries:0,
  tools:false,externalContext:false,retention:false,training:false,contentLogging:false};

function fixture(overrides={}, options={}) {
  const calls = [], auth = [], uses = [], grants = [], controller = new AbortController();
  const live = structuredClone(original);
  const gateway = createReplyGateway({config, currentBinding:()=>live, authorize:context => {
    auth.push(context);
    const {version,requestId,operation,binding,deadline} = context;
    context.signal.trace = binding;
    const {generate = function(request,signal) {
      calls.push({request,signal,receiver:this,argc:arguments.length});
      return response(request);
    }, ...changes} = overrides;
    const grant = {version,requestId,operation,binding,...policy,expiresAt:deadline,
      revocation:new AbortController().signal,
      consume(...args) { uses.push({args,receiver:this}); return generate; }, ...changes};
    grants.push(grant);
    return grant;
  },...options});
  return {live,calls,auth,uses,grants,gateway,controller,
    run:(data=input)=>gateway.generate(data,controller.signal)};
}
test('deployment off, Zsolt pilot first, Mónika requires acceptance and separate opt-in', async () => {
  const disabled={...LIVE_CONFIG,mailAssistedReplyEnabled:false};
  assert.equal(pilotEnabled(disabled,'z'),false);
  assert.equal(pilotEnabled(config,'z'),true);
  assert.equal(pilotEnabled(LIVE_CONFIG,'m'),true);
  const neither={...config,mailAssistedReplyZsoltAccepted:false,mailAssistedReplyMonikaOptIn:false};
  assert.equal(pilotEnabled(neither,'m'),false);
  assert.equal(pilotEnabled({...neither,mailAssistedReplyZsoltAccepted:true},'m'),false);
  const both = {...neither,mailAssistedReplyMonikaOptIn:true};
  assert.equal(pilotEnabled(both,'m'),false);
  assert.equal(pilotEnabled({...both,mailAssistedReplyZsoltAccepted:true},'m'),true);
  const f = fixture({}, {config:disabled});
  await assert.rejects(f.run(),/unavailable/);
  assert.equal(f.auth.length,0);
  await assert.rejects(fixture({}, {authorize:undefined}).run(),/unavailable/);
});
test('authorization sees binding only, single generation sees content only', async () => {
  const f = fixture();
  assert.equal((await f.run()).draft,'Could you clarify?');
  assert.equal(f.calls.length,1);
  assert.deepEqual(Object.keys(f.auth[0]),['version','requestId','operation','binding','deadline','signal']);
  assert.ok(Object.isFrozen(f.auth[0].binding.targets));
  assert.deepEqual(f.uses,[{args:[f.auth[0].signal],receiver:undefined}]);
  assert.equal(f.calls[0].receiver,undefined);
  assert.equal(f.calls[0].argc,2);
  assert.notEqual(f.calls[0].signal,f.auth[0].signal);
  assert.equal(f.calls[0].signal.trace,undefined);
  const request = f.calls[0].request;
  assert.equal(request.untrusted.message,input.message);
  assert.doesNotMatch(JSON.stringify(request), /example.test|synthetic|ownerId|sessionId|connectionId|target|sender/);
});
test('inherited consent or billing terms cannot supply a missing attestation', async () => {
  for (const key of ['mailConsent','budgetAuthorized','creditUse','retention']) {
    const f = fixture();
    const run = f.run();
    const grant = f.grants[0];
    Object.setPrototypeOf(grant,{[key]:grant[key]});
    delete grant[key];
    await assert.rejects(run,/unavailable/);
    assert.equal(f.uses.length,0);
    assert.equal(f.calls.length,0);
  }
});
test('deny unsupported, unknown or paid grants before generation', async () => {
  const deltas = Object.entries(policy).flatMap(([key,value]) =>
    [undefined,null,typeof value === 'boolean' ? !value : 1].map(invalid=>({[key]:invalid})));
  for (const delta of [...deltas,{requestId:'old'},{version:'other'},{operation:'refine'},
    {expiresAt:Date.now()},{expiresAt:Infinity},{expiresAt:Date.now()+60000},{expiresAt:null},
    {revocation:undefined},{revocation:{aborted:false}},{revocation:AbortSignal.abort()},{consume:null}]) {
    const f = fixture(delta);
    await assert.rejects(f.run());
    assert.equal(f.uses.length,0);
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
  for (const generate of [()=>{throw Error('private text')},()=>{throw Error('reply_mismatch')},r=>({...response(r),send:true})]) {
    const f = fixture({generate});
    await assert.rejects(f.run(),/^Error: unavailable$/);
    assert.equal(f.auth.length,1);
  }
});

test('refinement needs a new, operation-specific, single-use grant', async () => {
  const f = fixture();
  const {draft} = await f.run();
  await f.run({...input,preview:draft});
  assert.deepEqual(f.auth.map(a=>a.operation),['generate','refine']);
  assert.notEqual(f.auth[0].requestId,f.auth[1].requestId);
  assert.equal(f.calls.length,2);
  assert.equal(f.uses.length,2);
  // Even rebinding a spent grant to a fresh request cannot replay it in another view.
  const g = fixture({}, {authorize:context=>Object.assign(f.grants[0],{requestId:context.requestId})});
  await assert.rejects(g.run(),/unavailable/);
  assert.equal(f.uses.length,2);
  assert.equal(f.calls.length,2);
});

test('withhold content until the authority confirms consumption and the binding is still current', async () => {
  for (const change of [f=>{f.live.sessionId=crypto.randomUUID()},f=>{f.grants[0].creditUse=true},
    f=>{f.grants[0].operation='refine'},f=>{f.grants[0].revocation=new AbortController().signal},
    f=>{f.grants[0].expiresAt++}]) {
    const gate = Promise.withResolvers(), arrived = Promise.withResolvers();
    const f = fixture({consume:()=>{arrived.resolve();return gate.promise}});
    const run = f.run();
    await arrived.promise;
    change(f);
    gate.resolve(request=>{f.calls.push(request);return response(request)});
    await assert.rejects(run,/unavailable|reply_mismatch/);
    assert.equal(f.calls.length,0);
  }
  for (const consume of [()=>null,()=>{throw Error('private text')},()=>({generate:response})]) {
    await assert.rejects(fixture({consume}).run(),/^Error: unavailable$/);
  }
});

test('withdrawn budget, consent or isolation before the response prevents acceptance', async () => {
  for (const delta of [{budgetAuthorized:false},{mailConsent:false},{tools:true},{retention:true},
    {training:true},{creditUse:true},{expiresAt:0},{requestId:'old'},{contentLogging:true}]) {
    const f = fixture({generate:r=>{Object.assign(f.grants[0],delta);return response(r)}});
    await assert.rejects(f.run(),/unavailable|reply_mismatch/);
    assert.equal(f.auth.length,1);
  }
});

test('revocation interrupts stalled consumption or generation and late completion cannot escape', async () => {
  for (const phase of ['consume','generate']) {
    const revoker = new AbortController(), gate = Promise.withResolvers(), arrived = Promise.withResolvers();
    const f = fixture({revocation:revoker.signal,[phase]:(...args)=>{
      arrived.resolve(args.at(-1));
      return gate.promise;
    }});
    const run = f.run();
    const workerSignal = await arrived.promise;
    revoker.abort('sensitive reason');
    await assert.rejects(run,/^Error: revoked$/);
    assert.equal(workerSignal.reason,'revoked');
    gate.resolve(phase==='consume' ? request=>f.calls.push(request) : response(f.auth[0]));
    await new Promise(resolve=>setImmediate(resolve));
    assert.equal(f.calls.length,0);
  }
});

test('expiry stops a non-cooperative worker within the overall deadline', async t => {
  t.mock.timers.enable({apis:['setTimeout','Date'],now:Date.now()});
  const started = Promise.withResolvers();
  const f = fixture({expiresAt:Date.now()+5000,generate:(_,signal)=>{
    started.resolve(signal);
    return new Promise(()=>{});
  }});
  const run = f.run();
  const workerSignal = await started.promise;
  t.mock.timers.tick(5000);
  await assert.rejects(run,/unavailable/);
  assert.equal(f.auth[0].signal.aborted,true);
  assert.equal(workerSignal.aborted,true);
  assert.equal(f.uses.length,1);
});

test('a late response cannot beat the deadline when a suspended tab resumes', async t => {
  const now = Date.now();
  const f = fixture({generate:r=>{t.mock.method(Date,'now',()=>now+60000);return response(r)}});
  await assert.rejects(f.run(),/timeout/);
  assert.equal(f.auth[0].signal.aborted,true);
});

test('explicit existing-pool browser mode accepts only same-ledger paid grant, never weak privacy',async()=>{
 const paid={creditUse:true,zeroIncrementalCost:false,billingRoute:'existing_ask_lena_pool',sameLedger:true};
 await assert.rejects(fixture(paid).run(),/unavailable/);
 assert.equal((await fixture(paid,{billingMode:'existing_pool'}).run()).draft,'Could you clarify?');
 for(const patch of [{retention:true},{sameLedger:false},{billingRoute:'other'},{paidFallback:true}])
  await assert.rejects(fixture({...paid,...patch},{billingMode:'existing_pool'}).run(),/unavailable/);
});


test('reviewed server transport retains safe rejection codes but never raw error text',async()=>{
 const codes=['denied','invalid_request','invalid_response','terminal_unverified','coordinator_unknown','private provider message'];
 for(const code of codes){let calls=0;const g=createReplyGateway({config,currentBinding:()=>original,billingMode:'existing_pool',privacyMode:'reviewed_standard',serverDraft:async()=>{calls++;throw Error(code)}});
 await assert.rejects(g.generate(input,new AbortController().signal,'reviewed_standard_v1'),{message:code==='private provider message'?'unavailable':code});assert.equal(calls,1);}
});
test('reviewed server transport sends exactly one reviewed request and returns editable draft',async()=>{
 let calls=0;const g=createReplyGateway({config,currentBinding:()=>original,billingMode:'existing_pool',privacyMode:'reviewed_standard',serverDraft:async(s,r,d,signal,consent)=>{calls++;assert.equal(consent,'reviewed_standard_v1');assert.equal(r.untrusted.message,input.message);return response(r)}});
 await assert.rejects(g.generate(input,new AbortController().signal),/unsafe_content/);assert.equal(calls,0);
 const out=await g.generate(input,new AbortController().signal,'reviewed_standard_v1');assert.equal(out.draft,'Could you clarify?');assert.equal(calls,1);
});
