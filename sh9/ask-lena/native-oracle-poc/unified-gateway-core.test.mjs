import {test} from 'node:test';
import assert from 'node:assert/strict';
import {request} from 'node:http';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {gateway,normalizeEvidence} from './unified-gateway-core.mjs';

test('private mode never exposes web evidence',()=>{
  const r=normalizeEvidence('text',{webSearchCalls:1,sources:[{url:'https://example.org'}],media:[{image:'https://example.org/a.jpg',source:'https://example.org'}]});
  assert.deepEqual(r,{mode:'text',sources:[],media:[],webCalls:0,searchStatus:'not_requested',mediaStatus:'not_requested'});
});
test('sources and media are bounded, deduplicated and filtered',()=>{
  const a={url:'https://example.org',title:'source'};
  const m={image:'https://example.org/a.jpg',source:'https://example.org/page'};
  const r=normalizeEvidence('visual',{webSearchCalls:2,sources:[a,a,{url:'javascript:alert(1)'},{url:'https://127.0.0.1'},{url:'https://example.internal'}],media:[m,m,{...m,image:'http://example.org/a.jpg'},{...m,source:'https://user:pass@example.org'}]});
  assert.equal(r.sources.length,1);assert.equal(r.media.length,1);
  assert.equal(r.searchStatus,'verified_events');assert.equal(r.mediaStatus,'available');
});
test('missing media is not missing text; missing sources remain unverified',()=>{
  assert.equal(normalizeEvidence('visual',{webSearchCalls:2,sources:[{url:'https://example.org'}]}).mediaStatus,'missing');
  assert.equal(normalizeEvidence('web',{webSearchCalls:2}).searchStatus,'unverified');
});
test('socket protocol: consent, routing, nonblocking images, errors',async()=>{
  const dir=await mkdtemp(join(tmpdir(),'sho-unified-')),socket=join(dir,'gateway.sock');
  let calls=[],fail=false,connected=true;
  const engine=mode=>({getSession:async()=>({status:connected?'connected':'disconnected',sharing:connected}),listModels:async()=>[{slug:'test-model'}],streamResponse:async({onDelta})=>{calls.push(mode);onDelta('hello');if(fail)throw Error('SECRET');return {text:'hello',webSearchCalls:mode==='text'?0:2,sources:mode==='text'?[]:[{url:'https://example.org'}],media:[]};}});
  const server=gateway({text:engine('text'),web:engine('web'),visual:engine('visual')});
  const call=(body,headers={})=>new Promise((resolve,reject)=>{
    const req=request({socketPath:socket,path:body===undefined?'/health':'/v1/stream',method:body===undefined?'GET':'POST',headers:{'Content-Type':'application/json',...headers}},res=>{let text='';res.setEncoding('utf8');res.on('data',x=>text+=x);res.on('end',()=>resolve({status:res.statusCode,text}));});req.on('error',reject);req.end(body===undefined?undefined:JSON.stringify(body));
  });
  const events=r=>r.text.trim().split('\n').map(JSON.parse);
  try{
    await new Promise((ok,no)=>{server.once('error',no);server.listen(socket,ok);});
    assert.equal((await call()).status,200);
    assert.equal((await call({prompt:'x',mode:'visual'})).status,403);
    assert.equal((await call({prompt:'x',mode:'web',publicSearch:false})).status,403);
    assert.equal((await call({prompt:'x',mode:'text',publicSearch:true})).status,400);
    assert.equal((await call({prompt:'x',mode:'bad'})).status,400);
    assert.equal((await call({prompt:'x'},{Origin:'https://example.org'})).status,403);
    assert.deepEqual(calls,[]);
    const a=events(await call({prompt:'x'}));assert.equal(a.at(-1).mode,'text');
    const b=events(await call({prompt:'x',mode:'web',publicSearch:true}));assert.equal(b.at(-1).searchStatus,'verified_events');
    const c=events(await call({prompt:'x',mode:'visual',publicSearch:true}));assert.deepEqual(c.map(x=>x.type),['delta','evidence','done']);assert.equal(c.at(-1).answerReady,true);assert.equal(c.at(-1).mediaStatus,'missing');
    assert.deepEqual(calls,['text','web','visual']);
    connected=false;assert.equal((await call({prompt:'x'})).status,503);connected=true;
    fail=true;const bad=await call({prompt:'x'});assert.match(bad.text,/STREAM_HOLD/);assert.doesNotMatch(bad.text,/SECRET/);
  }finally{server.closeAllConnections();await new Promise(r=>server.close(r));await rm(dir,{recursive:true,force:true});}
});
