import { test } from 'node:test';
import assert from 'node:assert/strict';
import { request } from 'node:http';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gateway } from './gateway-core.mjs';

test('private streaming gateway: health, rejection, auth, streaming, concurrency, error',async()=>{
  const dir=await mkdtemp(join(tmpdir(),'sho-gateway-'));const socket=join(dir,'gateway.sock');
  let connected=true,calls=0,fail=false,release;
  const sdk={getSession:async()=>({status:connected?'connected':'disconnected',sharing:connected}),listModels:async()=>[{slug:'test-model'}],streamResponse:async({onDelta})=>{calls++;if(fail)throw Error('secret must not leak');if(release)await release;onDelta('SHO_');onDelta('OK');return {text:'SHO_OK'};}};
  const server=gateway(sdk,{maxBytes:100});
  const call=(path,body,headers={})=>new Promise((resolve,reject)=>{
    const req=request({socketPath:socket,path,method:body===undefined?'GET':'POST',headers:{...(body===undefined?{}:{'Content-Type':'application/json'}),...headers}},res=>{let text='';res.setEncoding('utf8');res.on('data',x=>text+=x);res.on('end',()=>resolve({status:res.statusCode,text}));});req.on('error',reject);req.end(body);
  });
  try{
    await new Promise((ok,no)=>{server.once('error',no);server.listen(socket,ok);});
    assert.equal((await call('/health')).status,200);assert.equal(calls,0);
    assert.equal((await call('/v1/stream','{}',{Origin:'https://example.com'})).status,403);
    assert.equal((await call('/v1/stream','{')).status,400);
    assert.equal((await call('/v1/stream',JSON.stringify({prompt:'x',tools:[]}))).status,400);
    assert.equal((await call('/v1/stream',JSON.stringify({prompt:'x'.repeat(101)}))).status,413);
    connected=false;assert.equal((await call('/v1/stream','{"prompt":"hello"}')).status,503);assert.equal(calls,0);connected=true;
    const result=await call('/v1/stream','{"prompt":"hello"}');assert.equal(result.status,200);const events=result.text.trim().split('\n').map(JSON.parse);assert.equal(events.filter(x=>x.type==='delta').map(x=>x.text).join(''),'SHO_OK');assert.equal(events.at(-1).type,'done');assert.equal(calls,1);
    let unblock;release=new Promise(r=>unblock=r);const first=call('/v1/stream','{"prompt":"hello"}');
    try{for(let i=0;calls<2&&i<100;i++)await new Promise(r=>setTimeout(r,5));assert.equal(calls,2);assert.equal((await call('/v1/stream','{"prompt":"hello"}')).status,429);}finally{unblock();}
    await first;release=null;fail=true;const bad=await call('/v1/stream','{"prompt":"hello"}');assert.match(bad.text,/STREAM_HOLD/);assert.doesNotMatch(bad.text,/secret/);
  }finally{server.closeAllConnections();await new Promise(r=>server.close(r));await rm(dir,{recursive:true,force:true});}
});
