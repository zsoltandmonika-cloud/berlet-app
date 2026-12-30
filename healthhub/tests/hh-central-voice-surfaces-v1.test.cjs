'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const read=p=>fs.readFileSync(path.resolve(__dirname,'../..',p),'utf8');
const vault=read('healthhub/central-vault/daily-health-sync.js');
const surface=read('healthhub/hh-central-voice-surfaces-v1.js');
const medical=read('healthhub/live-v299.js');
const ai=read('healthhub/live-v331.js');
const medication=read('healthhub/smart-medication-search-ui-v1.js');
const index=read('healthhub/index.html');
const adapter=vault.slice(vault.indexOf('function voiceProfile()'),vault.indexOf('window.HH_DAILY_HEALTH_SYNC_V319={getVoiceClient'));
function authHarness(){
 let p='z',stored=null,allowed=['zsolt'],mutate=false,calls=[];
 const handlers=new Map();
 const window={addEventListener(e,fn){handlers.set(e,fn)},removeEventListener(e){handlers.delete(e)}};
 const server='https://vhsrupphzcjkdrusonzh.supabase.co';
 const ctx={window,localStorage:{getItem:()=>p},CFG:{publishableKey:'QA_PUBLIC'},SKEY:'test-session',REM:'test-remember',session:null,profiles:null,active:()=>true,url:s=>server+s,sRead:()=>stored,ensureToken:async()=>{},AbortSignal,fetch:async(url,opts)=>{
  calls.push(url);assert.equal(opts.headers.Authorization,'Bearer qa-token');
  assert.ok([server+'/auth/v1/user',server+'/rest/v1/hh_profiles?select=profile_key'].includes(url));
  if(mutate)stored={access_token:'other-token'};
  return {ok:true,json:async()=>url.endsWith('/user')?{id:'qa-owner'}:allowed.map(profile_key=>({profile_key}))};
 }};
 vm.createContext(ctx);vm.runInContext(adapter+'\nthis.adapter=voiceClient;this.authorized=voiceAuthorized;',ctx);
 return {ctx,client:ctx.adapter,calls,handlers,login(){stored=ctx.session={access_token:'qa-token'};ctx.profiles={z:'zsolt',m:'monika'}},setProfile:v=>{p=v},allow:v=>{allowed=v},mutate:()=>{mutate=true},logout(){stored=ctx.session=null;ctx.profiles=null}};
}
test('Health Vault voice auth checks only user and profile ACL; no patient records',async()=>{
 const h=authHarness();assert.equal(h.ctx.authorized(),false);
 assert.equal((await h.client.auth.getSession()).data.session,null);assert.equal(h.calls.length,0);
 h.login();assert.equal(h.ctx.authorized(),true);
 const s=(await h.client.auth.getSession()).data.session;
 assert.equal(s.user.id,'qa-owner');assert.equal(s.access_token,'qa-token');assert.equal(h.calls.length,2);
 h.setProfile('m');assert.equal((await h.client.auth.getSession()).data.session,null,'remote ACL denies other profile');
 h.allow(['monika']);assert.equal((await h.client.auth.getUser('qa-token')).data.user.id,'qa-owner');
 h.mutate();assert.equal((await h.client.auth.getUser('qa-token')).data.user,null,'session change aborts identity verification');
});
test('auth change revokes immediately, no stale result after unsubscribe',async()=>{
 const h=authHarness(),seen=[];h.login();
 const sub=h.client.auth.onAuthStateChange((e,s)=>seen.push({e,s}));
 h.logout();h.handlers.get('healthhub:central-auth-changed')();
 assert.equal(seen[0].e,'SIGNED_OUT');assert.equal(seen[0].s,null);
 sub.data.subscription.unsubscribe();assert.equal(h.handlers.size,0);
});
function spaHarness(){
 let auth=false,medicalOn=false,medOn=false,detail=false,open=false,other=false;const raf=[],calls=[],events={};
 const body={},client={auth:{}},modal={get open(){return open},get dataset(){return {detail:String(detail)}}};
 const doc={body,hidden:false,readyState:'complete',getElementById(id){if(id==='hhLenaSmart299')return {classList:{contains:()=>medicalOn}};if(id==='healthSection')return {classList:{contains:()=>medOn}};if(id==='shoMedSearchV1')return modal;return null},querySelector(s){return s==='dialog[open]'?(open||other?modal:null):s==='.shoMedInlineV1'&&medOn?{}:null},addEventListener(e,fn){events[e]=fn}};
 const w={healthSectionKind:'medications',HH_DAILY_HEALTH_SYNC_V319:{hasVoiceSession:()=>auth,getVoiceClient:()=>client},SHOFieldVoice:{cancel(){calls.push('cancel')},unmountGauge(){calls.push('unmount')},mountGauge(c,host){assert.equal(c,client);calls.push(host===modal?'modal':'page')},bind(o){assert.equal(o.manageGauge,false);return o}},requestAnimationFrame:fn=>raf.push(fn),addEventListener(e,fn){events[e]=fn}};
 vm.runInNewContext(surface,{window:w,document:doc,MutationObserver:class{observe(){}}});
 function flush(){while(raf.length)raf.shift()()}
 function update(values){if('auth'in values)auth=values.auth;if('medical'in values)medicalOn=values.medical;if('med'in values)medOn=values.med;if('open'in values)open=values.open;if('detail'in values)detail=values.detail;if('other'in values)other=values.other;w.HHCentralVoiceV1.refreshGauge();flush()}
 return {w,doc,calls,events,update,flush};
}
test('meter appears only on authorized active AI screens, follows modal and cancels on navigation',()=>{
 const h=spaHarness();h.flush();assert.equal(h.calls.at(-1),'unmount');
 h.update({medical:true});assert.equal(h.calls.at(-1),'unmount');
 h.update({auth:true});assert.equal(h.calls.at(-1),'page');
 h.update({medical:false,med:true});assert.deepEqual(h.calls.slice(-2),['cancel','page']);
 h.update({open:true});assert.equal(h.calls.at(-1),'modal');
 h.update({detail:true});assert.equal(h.calls.at(-1),'unmount');
 h.update({open:false,detail:false});assert.equal(h.calls.at(-1),'page');
 h.update({other:true});assert.equal(h.calls.at(-1),'unmount');
 h.update({other:false,med:false});assert.equal(h.calls.at(-1),'unmount');
 const bound=h.w.HHCentralVoiceV1.bind({button:{},input:{}});assert.equal(bound.manageGauge,false);
});
test('real medical and both medication controls use the central adapter; search is never auto-triggered by dictation',()=>{
 for(const source of [vault,surface,medical,ai,medication])new vm.Script(source);
 for(const pattern of [/sho-global-cost-gauge-v1\.js/,/sho-field-voice-v1\.js/,/hh-central-voice-surfaces-v1\.js/])assert.match(index,pattern);
 assert.match(medical,/centralVoice=svc\.bind/);assert.match(medical,/bindClick:false/);assert.match(medical,/if\(voiceBusy\)/);
 assert.match(ai,/hhMedicalVoiceBusyV1/);assert.match(ai,/hhAi331Privacy/);
 assert.doesNotMatch(medical,/webkitSpeechRecognition|micStartRecognizer353/);assert.doesNotMatch(ai,/webkitSpeechRecognition/);
 assert.match(medication,/voice=service\?\.bind/);assert.match(medication,/x\.voice=service\?\.bind/);
 assert.doesNotMatch(medication,/core\.voice\(|voice\.start\(/);
 assert.match(medication,/credentials:'omit'/);assert.match(medication,/if\(!inlineValid\(x\)\|\|x\.mic\.getAttribute\('aria-pressed'\)==='true'\)return/);
});
