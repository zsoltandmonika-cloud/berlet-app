import test from 'node:test';
import assert from 'node:assert/strict';
import {admitSearchTask} from './edge-admission.mjs';
const a='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',b='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',f='cccccccc-cccc-4ccc-8ccc-cccccccccccc';
function fixture(){
 let held=false,releases=0;
 const rpc=async(name,p)=>{assert.equal(name,'sho_lena_shared_task_v1');if(p.p_op==='acquire'){if(held)return {ok:false,code:'busy'};held=true;return {ok:true,fence:f}}assert.equal(p.p_fence,f);held=false;releases++;return {ok:true}};
 const start=(extra={})=>admitSearchTask({rpc,ownerId:a,profile:'zsolt',requestId:b,signal:new AbortController().signal,authorize:async()=>true,...extra});
 return {start,held:()=>held,releases:()=>releases};
}
test('search admission blocks second device through the final branch',async()=>{
 const x=fixture(),g=await x.start(),t=g.activity.begin();
 assert.equal(g.ok,true);assert.equal((await x.start()).code,'busy');
 t.finish({terminal:true});assert.equal((await g.finish()).ok,true);
 assert.equal((await g.finish()).code,'already_finished');assert.equal(x.releases(),1);
});
test('failed reauthorization clears unstarted task',async()=>{
 const x=fixture();assert.equal((await x.start({authorize:async()=>false})).code,'denied');assert.equal(x.held(),false);
});
test('unknown terminal branch holds task',async()=>{
 const x=fixture(),g=await x.start(),t=g.activity.begin();t.finish({terminal:false});
 assert.equal((await g.finish()).code,'terminal_unverified');assert.ok(x.held());
 assert.equal((await x.start()).code,'busy');
});
test('pending activity holds task and prohibits new branches after close',async()=>{
 const x=fixture(),g=await x.start();g.activity.begin();
 assert.equal((await g.finish()).code,'terminal_unverified');assert.throws(()=>g.activity.begin(),/sealed/);assert.ok(x.held());
});
test('disconnected caller cannot start new work',async()=>{
 const x=fixture(),c=new AbortController();c.abort();
 assert.equal((await x.start({signal:c.signal})).code,'cancelled');assert.equal(x.held(),false);
});

test('admission never coerces caller IDs or fencing tokens',async()=>{
 const x=fixture();assert.equal((await x.start({ownerId:{toString:()=>a}})).code,'denied');
 assert.equal((await x.start({requestId:{toString:()=>b}})).code,'denied');
 assert.equal((await x.start({rpc:async()=>({ok:true,fence:{toString:()=>f}})})).code,'coordinator_unknown');
 assert.equal(x.held(),false);
});
