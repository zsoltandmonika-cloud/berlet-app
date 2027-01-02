import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {workspaceFlagAllows,readWorkspaceFlag,accountViewPreferenceKey,normalizeWorkspacePreference} from './account-workspace.mjs';
const schema='sho.co.account-workspace/1';
test('shipping rollout config is valid; explicit profile scope is enforced',()=>{
 const f=JSON.parse(readFileSync(new URL('./account-workspace-rollout.json',import.meta.url)));
 assert.deepEqual(Object.keys(f).sort(),['enabled','profiles','schema']);
 assert.equal(f.schema,schema);
 assert.equal(typeof f.enabled,'boolean');
 assert.ok(Array.isArray(f.profiles));
 assert.ok(f.profiles.every(p=>['z','m'].includes(p)));
 assert.equal(new Set(f.profiles).size,f.profiles.length);
 if(!f.enabled)assert.deepEqual(f.profiles,[]);
 for(const p of ['z','m']){
  assert.equal(workspaceFlagAllows(f,p),f.enabled&&f.profiles.includes(p));
  assert.equal(workspaceFlagAllows({schema,enabled:false,profiles:[]},p),false);
  assert.equal(workspaceFlagAllows({schema,enabled:true,profiles:['m','z']},p),true);
 }
});
test('strict profile-specific gate, fail closed for malformed states',()=>{
 for(const p of ['z','m']){
  assert.equal(workspaceFlagAllows({schema,enabled:true,profiles:[p]},p),true);
  assert.equal(workspaceFlagAllows({schema,enabled:true,profiles:[p==='z'?'m':'z']},p),false);
  for(const f of [null,{}, {schema,enabled:'true',profiles:[p]}, {schema,enabled:true,profiles:[p,p]}, {schema,enabled:true,profiles:[p,'other']}, {schema,enabled:true,profiles:[p],other:true}])assert.equal(workspaceFlagAllows(f,p),false);
 }
});
test('central OFF, network failure, timeout and aborted request never activate',async()=>{
 const response=value=>({ok:true,text:async()=>JSON.stringify(value)});
 let request;
 assert.equal(await readWorkspaceFlag('m',{fetcher:async(url,opts)=>(request={url,opts},response({schema,enabled:true,profiles:['m']}))}),true);
 assert.equal(request.opts.cache,'no-store');assert.equal(request.opts.credentials,'omit');assert.equal(request.opts.redirect,'error');
 assert.equal(await readWorkspaceFlag('m',{fetcher:async()=>response({schema,enabled:false,profiles:[]})}),false);
 assert.equal(await readWorkspaceFlag('m',{fetcher:async()=>{throw Error('offline')}}),false);
 assert.equal(await readWorkspaceFlag('m',{timeout:10,fetcher:()=>new Promise(()=>{})}),false);
 const ctl=new AbortController();ctl.abort();
 assert.equal(await readWorkspaceFlag('m',{signal:ctl.signal,fetcher:()=>{throw Error('must not fetch')}}),false);
});
test('local cosmetic settings cannot cross owner, profile or account',()=>{
 const keys=new Set(['o1','o2'].flatMap(o=>['m','z'].flatMap(p=>['a','b'].map(a=>accountViewPreferenceKey(o,p,a)))));
 assert.equal(keys.size,8);assert.throws(()=>accountViewPreferenceKey('o','other','a'));
 assert.deepEqual(normalizeWorkspacePreference({label:'  Teszt  ',color:'#123456',hidden:true,order:20,account:'wrong',provider:'wrong',folder:'wrong',token:'wrong'}),{label:'Teszt',color:'#123456',hidden:true,order:20});
 assert.deepEqual(normalizeWorkspacePreference({label:'bad\u0000',color:'url(x)',order:-1,hidden:'yes'}),{});
});
