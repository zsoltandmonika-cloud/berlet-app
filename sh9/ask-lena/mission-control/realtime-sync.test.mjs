import test from 'node:test';
import assert from 'node:assert/strict';
import {createRealtimeSync,validateRealtimeRow,createSupabaseRealtimeTransport} from './realtime-sync.mjs';
const owner='00000000-0000-4000-8000-000000000001',other='00000000-0000-4000-8000-000000000002';
const sha='a'.repeat(40);
function row(revision,overrides={}){
 const snapshot={id:'MC-002',kind:'travel-redesign',state:'queued',observedAt:'2026-01-01T00:00:00Z',milestones:Array(8).fill('pending'),checks:Object.fromEntries(['golden','profiles','functions','visual-qa','pwa','mobile'].map(k=>[k,'pending'])),events:[],blockers:[],pwaFailures:0,elapsedMs:null,activeMs:null,testingMs:null,waitingMs:null,developmentMs:null,evidence:sha};
 return {owner_id:owner,mission_id:'MC-002',revision,event_key:'00000000-0000-4000-8000-000000000003',kind:'snapshot',recorded_at:'2026-01-01T00:00:00Z',evidence_sha:sha,snapshot,...overrides};
}
test('reject other owner, unknown mission, malformed revision and mismatched evidence',()=>{
 assert.ok(validateRealtimeRow(row(1),owner,['MC-002']));
 for(const r of [row(1,{owner_id:other}),row(1,{mission_id:'MC-003'}),row(0),row(1,{evidence_sha:'b'.repeat(40)}),row(1,{kind:'made-up'})])assert.equal(validateRealtimeRow(r,owner,['MC-002']),null);
});
test('subscribe before catchup; deduplicate and discard out-of-order full snapshots',async()=>{
 let receive,status,resolve;const seen=[],states=[];
 const sync=createRealtimeSync({ownerId:owner,missionIds:['MC-002'],loadLatest:()=>new Promise(r=>resolve=r),subscribe:(r,s)=>{receive=r;status=s;return ()=>{}},onSnapshot:r=>seen.push(r.revision),onState:s=>states.push(s)});
 sync.start();const pending=status('SUBSCRIBED');
 receive(row(3));receive(row(3));receive(row(2));resolve([row(1)]);await pending;
 assert.deepEqual(seen,[3]);assert.equal(states.at(-1),'subscribed');
 await status('CLOSED');receive(row(4));assert.deepEqual(seen,[3]);
 const reconnect=status('SUBSCRIBED');resolve([row(5)]);await reconnect;assert.deepEqual(seen,[3,5]);
 sync.stop();receive(row(6));assert.deepEqual(seen,[3,5]);
});
test('invalid rows fail closed and obsolete async catchup cannot mark subscription live',async()=>{
 let receive,status,resolve;const seen=[],states=[];
 const sync=createRealtimeSync({ownerId:owner,missionIds:['MC-002'],loadLatest:()=>new Promise(r=>resolve=r),subscribe:(r,s)=>{receive=r;status=s;return ()=>{}},onSnapshot:r=>seen.push(r),onState:s=>states.push(s)});
 sync.start();const pending=status('SUBSCRIBED');receive(row(1,{owner_id:other}));resolve([row(1)]);await pending;
 assert.equal(states.at(-1),'invalid');assert.deepEqual(seen,[]);sync.stop();
});
test('transport requests owner-filtered INSERT and removes channel on stop',()=>{
 let filter,removed=false,callback;
 const channel={on(type,f,cb){assert.equal(type,'postgres_changes');filter=f;callback=cb;return this},subscribe(){return this}};
 const transport=createSupabaseRealtimeTransport({channel:()=>channel,from(){},removeChannel(c){assert.equal(c,channel);removed=true}},owner);
 const seen=[];const unsubscribe=transport.subscribe(r=>seen.push(r),()=>{});
 assert.deepEqual(filter,{event:'INSERT',schema:'public',table:'sho_mc_realtime_events',filter:'owner_id=eq.'+owner});
 callback({new:row(1)});assert.equal(seen.length,1);unsubscribe();assert.equal(removed,true);
});

import {combineMissionSnapshots} from './worker-status.mjs?v=20261220-7';
import {connectRealtimeDashboard} from './realtime-dashboard.mjs';
test('dashboard prefers newer realtime, never regresses a public snapshot, and falls back on disconnect',()=>{
 const old=row(1).snapshot;
 const newer={...old,observedAt:'2026-01-01T00:00:01Z'};
 const unknown={...newer,id:'MC-999'};
 const wrong={...newer,kind:'wallet-redesign'};
 assert.deepEqual(combineMissionSnapshots([old],[newer],true),[newer]);
 assert.deepEqual(combineMissionSnapshots([newer],[old],true),[newer]);
 assert.deepEqual(combineMissionSnapshots([old],[newer],false),[old]);
 assert.deepEqual(combineMissionSnapshots([],[unknown,wrong,newer],true),[newer]);
});
test('dashboard binding fails closed before network subscription without cost authorization or verified owner',async()=>{
 let touched=false;
 const client={auth:{async getUser(){touched=true;return {data:{user:{id:other}}}},onAuthStateChange(){throw Error('not reached')}}};
 await assert.rejects(connectRealtimeDashboard({client,ownerId:owner,costGate:()=>false}),/COST_GATE_CLOSED/);
 assert.equal(touched,false);
 await assert.rejects(connectRealtimeDashboard({client,ownerId:owner,costGate:()=>true}),/OWNER_IDENTITY_UNVERIFIED/);
 assert.equal(touched,true);
});
test('dashboard binding removes realtime subscription and private overlay on logout',async()=>{
 let authCallback,unsubscribed=false,closed=false,removed=false;
 const client={auth:{async getUser(){return {data:{user:{id:owner}}}},onAuthStateChange(fn){authCallback=fn;return {data:{subscription:{unsubscribe(){unsubscribed=true}}}}}}};
 const binding=await connectRealtimeDashboard({client,ownerId:owner,costGate:()=>true,makeSink:()=>({onSnapshot(){},onState(){},close(){closed=true}}),createTransport:()=>({loadLatest:async()=>[],subscribe(){return ()=>{removed=true}}})});
 authCallback('SIGNED_OUT',null);await Promise.resolve();
 assert.equal(removed,true);assert.equal(closed,true);assert.equal(unsubscribed,true);binding.stop();
});

test('reconnect restores an unchanged latest revision after dashboard cleared its private overlay',async()=>{
 let receive,status;const seen=[];
 const sync=createRealtimeSync({ownerId:owner,missionIds:['MC-002'],loadLatest:async()=>[row(1)],subscribe:(r,s)=>{receive=r;status=s;return ()=>{}},onSnapshot:r=>seen.push(r.revision),onState:()=>{}});
 sync.start();await status('SUBSCRIBED');assert.deepEqual(seen,[1]);
 await status('CLOSED');await status('SUBSCRIBED');assert.deepEqual(seen,[1,1]);
 receive(row(1));assert.deepEqual(seen,[1,1]);sync.stop();
});
