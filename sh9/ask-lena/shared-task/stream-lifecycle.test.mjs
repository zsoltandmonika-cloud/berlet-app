import test from 'node:test';
import assert from 'node:assert/strict';
import {createTaskActivity,runTrackedTask} from './stream-lifecycle.mjs';

const uid='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',request='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',fence='cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const scope={ownerId:uid,requestId:request,profile:'zsolt',kind:'ask'};
const terminal={terminal:true};
function fixture(){
  let held=false,releases=0;
  const coordinator={async acquire(){if(held)return {ok:false,code:'busy'};held=true;return {ok:true,fence}},
    async release(s,f){assert.equal(f,fence);assert.deepEqual(s,scope);held=false;releases++;return {ok:true}}};
  const run=(execute,signal=new AbortController().signal)=>runTrackedTask({scope,signal,
    authorize:async()=>({allowed:true}),coordinator,execute});
  return {run,held:()=>held,releases:()=>releases};
}
test('first answer does not release while a second branch is running',async()=>{
  const x=fixture();let entered,finish;
  const started=new Promise(r=>entered=r);
  const job=x.run(async({activity})=>{
    const lena=activity.begin(),lilli=activity.begin();
    lena.finish(terminal);entered();
    await new Promise(r=>finish=r);lilli.finish(terminal);
    return {terminal:true,value:'answer'};
  });
  await started;assert.equal((await x.run(async()=>{throw Error('should not execute')})).code,'busy');
  assert.equal(x.releases(),0);finish();assert.deepEqual(await job,{ok:true,value:'answer'});
  assert.equal(x.held(),false);assert.equal(x.releases(),1);
});
test('unjoined branch or unverified provider termination retains the slot',async()=>{
  for(const mode of ['unjoined','unknown','inherited','missing-operation-proof']){
    const x=fixture();
    const result=await x.run(async({activity})=>{
      const branch=activity.begin();
      if(mode==='unknown')branch.finish({terminal:false});
      if(mode==='inherited')branch.finish(Object.create(terminal));
      if(mode==='missing-operation-proof')branch.finish(terminal);
      return mode==='missing-operation-proof'?{value:'answer'}:{terminal:true,value:'answer'};
    });
    assert.equal(result.code,'terminal_unverified');assert.ok(x.held());assert.equal(x.releases(),0);
  }
});
test('cancelled UI does not free provider slot before confirmed termination',async()=>{
  const x=fixture(),ctrl=new AbortController();let entered,finish;
  const started=new Promise(r=>entered=r);
  const job=x.run(async({activity})=>{
    const branch=activity.begin();entered();await new Promise(r=>finish=r);
    branch.finish(terminal);return {terminal:true,value:'discard'};
  },ctrl.signal);
  await started;ctrl.abort();assert.equal((await x.run(async()=>{throw Error('unexpected')})).code,'busy');
  finish();assert.equal((await job).code,'cancelled');assert.equal(x.releases(),1);
});
test('late dispatch, duplicate settlement and premature seal are observable',()=>{
  const a=createTaskActivity(),b=a.begin();
  assert.equal(a.seal().quiescent,false);assert.throws(()=>a.begin(),/sealed/);
  b.finish(terminal);assert.equal(a.snapshot().quiescent,true);
  assert.throws(()=>b.finish(terminal),/already_settled/);
});
test('cache-only task may release only with explicit operation proof',async()=>{
  const x=fixture();assert.deepEqual(await x.run(async()=>({terminal:true,value:'cached'})),{ok:true,value:'cached'});
  assert.equal(x.releases(),1);
});
test('unexpected exception remains fail closed without leaking exception content',async()=>{
  const x=fixture();assert.deepEqual(await x.run(async()=>{throw Error('private data')}),{ok:false,code:'terminal_unverified'});
  assert.ok(x.held());
});
