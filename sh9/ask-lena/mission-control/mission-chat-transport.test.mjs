import test from 'node:test';
import assert from 'node:assert/strict';
import {validateChatRow,createChatTransport,mergeChatRows,messageStatus} from './mission-chat-transport.mjs';
const owner='00000000-0000-4000-8000-000000000101',other='00000000-0000-4000-8000-000000000102',id='00000000-0000-4000-8000-000000000201',reply='00000000-0000-4000-8000-000000000202',mission='MC-002';
const question={owner_id:owner,mission_id:mission,message_id:id,sender:'user',body:'synthetic question',reply_to:null,created_at:'2026-01-01T00:00:00Z'};
const answer={...question,message_id:reply,sender:'assistant',reply_to:id,body:'synthetic reply',created_at:'2026-01-01T00:00:01Z'};
test('strict owner/mission filtering, immutable message IDs and reply state',()=>{
 assert.ok(validateChatRow(question,owner,mission));
 assert.equal(validateChatRow({...question,owner_id:other},owner,mission),null);
 assert.equal(validateChatRow({...question,mission_id:'MC-003'},owner,mission),null);
 assert.equal(validateChatRow({...answer,reply_to:null},owner,mission),null);
 assert.equal(validateChatRow({...question,body:'x'.repeat(4001)},owner,mission),null);
 const rows=mergeChatRows([question],[answer,question],owner,mission);
 assert.deepEqual(rows,[question,answer]);
 assert.equal(messageStatus(question,[]),'queued');
 assert.equal(messageStatus(question,rows),'answered');
 assert.equal(messageStatus(question,[{...answer,sender:'error'}]),'error');
 assert.throws(()=>mergeChatRows([question],[{...question,body:'conflict'}],owner,mission),/CHAT_ROW_CONFLICT/);
});
function mock({lost=false,initial=[]}={}){
 let rows=[...initial],inserts=0,callback,filter,removed=false;
 return {get inserts(){return inserts},get removed(){return removed},get filter(){return filter},push(r){callback({new:r})},from(name){
  assert.equal(name,'sho_mc_chat_messages');
  let conditions=[],payload=null;
  const filtered=()=>rows.filter(r=>conditions.every(([k,v])=>r[k]===v));
  const q={select(){return q},eq(k,v){conditions.push([k,v]);return q},order(){return q},limit(){return {data:filtered().slice().reverse(),error:null}},maybeSingle(){return {data:filtered()[0]??null,error:null}},insert(value){inserts++;payload=value;return q},single(){
   assert.deepEqual(Object.keys(payload).sort(),['body','message_id','mission_id']);
   const r={...question,body:payload.body,message_id:payload.message_id,mission_id:payload.mission_id};
   rows.push(r);return lost?{error:{message:'lost receipt'},data:null}:{data:r,error:null};
  }};return q;
 },channel(){const c={on(_e,f,fn){filter=f;callback=fn;return c},subscribe(fn){fn('SUBSCRIBED');return c}};return c},removeChannel(){removed=true}};
}
test('retry same message ID after lost receipt never resends',async()=>{
 const client=mock({lost:true});const transport=createChatTransport(client,owner,mission);
 assert.deepEqual(await transport.send({id,body:'synthetic question'}),question);
 assert.deepEqual(await transport.send({id,body:'synthetic question'}),question);
 assert.equal(client.inserts,1);
 await assert.rejects(transport.send({id,body:'different'}),/CHAT_ID_CONFLICT/);
 assert.equal(client.inserts,1);
 assert.deepEqual(await transport.history(),[question]);
});
test('realtime delivers only selected mission and owner, with cleanup',()=>{
 const client=mock(),transport=createChatTransport(client,owner,mission),received=[],states=[];
 const off=transport.subscribe(r=>received.push(r),s=>states.push(s));
 client.push({...answer,owner_id:other});client.push({...answer,mission_id:'MC-003'});client.push(answer);
 assert.deepEqual(received,[answer]);assert.deepEqual(states,['SUBSCRIBED']);
 assert.equal(client.filter.filter,'owner_id=eq.'+owner);off();assert.equal(client.removed,true);
});
