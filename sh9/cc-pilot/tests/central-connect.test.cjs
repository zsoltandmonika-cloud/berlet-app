'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm');
const fs=require('node:fs'),path=require('node:path');
const src=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8');
const {summarize,color}=require('../central-connect.js');
const now=Date.now(),stamp=new Date(now-30000).toISOString();
function fixture(){
 const ids={zsolt:'android-A',monika:'android-B'};
 const devices=Object.keys(ids).map(p=>({profile_key:p,verified_at:stamp,state:'online',last_seen_at:stamp,device_id:ids[p]}));
 const reports={};
 for(const p of Object.keys(ids))reports[p]={schema:'healthhub.orchestrator.device/1',deviceType:'android',deviceId:ids[p],activeProfile:p,
 lastSeenAt:stamp,lastHealthSyncAt:stamp,remoteAdminAllowed:true,capabilities:['gps_repair','remote_config','agent_reconcile'],
 familyGuardNativeGpsActive:true,smartLocationLastFixAt:stamp,familyGuardLastUploadedAt:stamp,familyGuardUploadStatus:'uploaded'};
 return [{google:'ok',devices},{dropbox:'ok',vault:'ok',ids,reports},'ok','ok',now]
}
test('both phones must pass',()=>assert.equal(color(summarize(...fixture())),'green'));
for(const owner of ['zsolt','monika'])for(const field of ['smartLocationLastFixAt','familyGuardLastUploadedAt']){
 test(owner+' '+field+' 15 minute threshold',()=>{
  const f=fixture();
  f[1].reports[owner][field]=new Date(now-899999).toISOString();
  assert.equal(color(summarize(...f)),'green');
  f[1].reports[owner][field]=new Date(now-900000).toISOString();
  assert.equal(color(summarize(...f)),'red')
 })
}
for(const [name,change,want] of [
 ['GPS off',(a,b)=>b.reports.monika.familyGuardNativeGpsActive=false,'red'],
 ['queued recovery',(a,b)=>b.reports.zsolt.familyGuardUploadStatus='queued','red'],
 ['stale fix',(a,b)=>b.reports.monika.smartLocationLastFixAt=new Date(now-901000).toISOString(),'red'],
 ['offline phone',a=>a.devices[0].state='offline','unknown'],
 ['identity conflict',a=>a.devices[1].device_id='android-C','red'],
 ['missing admin consent',(a,b)=>b.reports.monika.remoteAdminAllowed=false,'red'],
 ['Dropbox disconnected',(a,b)=>b.dropbox='login','red'],
 ['missing vault',(a,b)=>b.vault='missing','red'],
 ['no central proof',a=>a.devices=null,'unknown'],
 ['expired health',(a,b)=>b.reports.zsolt.lastHealthSyncAt=null,'red']
])test(name,()=>{const f=fixture();change(...f);assert.equal(color(summarize(...f)),want)});
test('outside Outlook cannot be inferred from calendar API',()=>{let f=fixture();f[2]='external';assert.equal(color(summarize(...f)),'unknown')});
function harness(native=true){
 const items={},els={},events={},doc={readyState:'loading',hidden:false,addEventListener(){},getElementById(k){
  return els[k]??={dataset:{},addEventListener(){},setAttribute(){},removeAttribute(){},replaceChildren(){},querySelector(){return {}}}
 }};
 const store={getItem:k=>items[k]??null,setItem:(k,v)=>items[k]=v,removeItem:k=>delete items[k]};
 const w={document:doc,location:{search:native?'?sh9native=1':'',href:'https://example.test/sh9/'},localStorage:store,sessionStorage:store,
 SH9_OUTLOOK_AGENDA_MODEL_V1:{analyze:()=>({})},addEventListener(k,f){events[k]=f},setInterval(){},setTimeout};
 return {items,w,doc,load:p=>vm.runInNewContext(src(p),{window:w,document:doc,URLSearchParams,URL,setTimeout,clearTimeout,console})}
}
const response=(data,status=200)=>({ok:status===200,status,json:async()=>data});
test('native Dropbox renews once, verifies both vault entries and separate phone records',async()=>{
 const {items,w,load}=harness(),[f,b]=fixture();let renew=0,missing=false;
 items['hh-dropbox-token-v2']=JSON.stringify({refresh_token:'dummy-test-only-value',expires_at:0});
 w.fetch=async(url,options)=>{
  if(url.endsWith('/oauth2/token')){renew++;return response({access_token:'demo'})}
  if(url.endsWith('/list_folder'))return response({entries:[]});
  if(url.endsWith('/get_metadata')){const p=JSON.parse(options.body).path;return missing&&p.includes('monika')?response({},409):response({'.tag':'file',size:1,path_lower:p.toLowerCase()})}
  const p=JSON.parse(options.headers['Dropbox-API-Arg']).path;
  return response(p.includes('registry')?{schema:'healthhub.device_registry/1',activePhones:b.ids,archived:[]}:p.includes('android-A')?b.reports.zsolt:b.reports.monika)
 };
 load('sh9-ota-browser-v1067.js');
 const check=()=>w.shoDropboxCheck(new AbortController().signal);
 assert.equal(color(summarize(f,await check(),'ok','ok',now)),'green');
 missing=true;const bad=await check();assert.equal(bad.vault,'missing');assert.equal(bad.dropbox,'ok');assert.equal(renew,1)
});
test('no saved Dropbox login does not launch a new grant',async()=>{
 const {w,load}=harness();load('sh9-ota-browser-v1067.js');assert.equal((await w.shoDropboxCheck(new AbortController().signal)).dropbox,'login')
});
test('native Outlook stays unverified',async()=>{
 const {w,load}=harness();load('outlook-agenda-v1.js');assert.equal(await w.shoAgendaCheck(new AbortController().signal),'external')
});
test('existing Guardian client renews and verifies both profile rights',async()=>{
 const {w,load,items}=harness();items['hh-guardian-family-auth-v785']='test';
 w.HH_CENTRAL_VAULT={enabled:true};w.supabase={createClient(){}};
 let n=0;const user={id:'demo'},rows=fixture()[0].devices;
 w.HH_GUARDIAN_LIVE_V785={getClient:()=>({auth:{onAuthStateChange(){},getSession:async()=>({data:{session:{user}}}),
 getUser:async()=>n?{data:{user}}:{error:{status:401}},refreshSession:async()=>{n++;return {}}},
 from:()=>({select:()=>({in:async()=>({data:rows}),data:rows})})})};
 load('family-hub/family-notifier-v880.js');
 const r=await w.HH_FAMILY_NOTIFIER_V880.familyEvidence();assert.equal(r.google,'ok');assert.equal(n,1);assert.equal(r.devices.length,2)
});
test('web Outlook checks actual Graph calendar after silent refresh',async()=>{
 const {items,w,load}=harness(false);
 const account='demo@example.test';
 items['sh9-ms-calendar-config-v1']=JSON.stringify({clientId:'00000000-0000-0000-0000-000000000001',account});
 w.SH9_OUTLOOK_PERSISTENCE_V2={load:async()=>({issuedAt:Date.now(),refreshToken:'test'}),save:async()=>true};
 let renew=0,probes=0;
 w.fetch=async url=>{
  if(String(url).endsWith('/token')){renew++;return response({access_token:'test',expires_in:3600})}
  if(String(url).includes('me?$select='))return response({mail:account});
  if(String(url).includes('me/calendar?$select=id')){probes++;return response({id:'demo'})}
  return response({value:[]});
 };
 load('outlook-agenda-v1.js');await new Promise(r=>setImmediate(r));
 assert.equal(await w.shoAgendaCheck(new AbortController().signal),'ok');
 assert.equal(renew,1);assert.equal(probes,1)
});
for(const search of ['?ccpilot=1','','?sh9native=1&hhOwner=zsolt','?sh9native=1&hhOwner=monika']){
test('lamp opens one check and OTA has its own control '+(search||'home'),async()=>{
 const {w,doc,load}=harness(),[f,b]=fixture();
 w.location.search=search;
 if(!search.includes('ccpilot')){
  assert.match(src('../index.html'),/data-central-home="1" src="\.\/cc-pilot\/central-connect\.js/);
  doc.currentScript={dataset:{centralHome:'1'}};
 }
 const expected=search.includes('monika')?0:1;
 const lamp=doc.getElementById('sh9OtaIndicatorV1043'),sink={},events={},attrs={},parts={};
 let probes=0,ota=0,repairs=0;w.shoFixAll=async()=>{repairs++;return []};
 Object.assign(lamp,{style:{setProperty(){}},dataset:{state:'ok'},getAttribute:k=>attrs[k],setAttribute:(k,v)=>attrs[k]=v,
 addEventListener:(k,fn)=>sink[k]=fn,click(){let stopped=false;sink.click({preventDefault(){},stopImmediatePropagation(){stopped=true}});if(!stopped)ota++}});
 const element=()=>({setAttribute(){},append(){},replaceChildren(){},style:{},querySelector:k=>parts[k]??=element(),showModal(){this.open=true},close(){this.open=false}});
 Object.assign(doc,{createElement:element,head:element(),body:element()});
 Object.assign(w,{navigator:{onLine:true},HTMLDialogElement:class{},addEventListener:(k,f)=>events[k]=f,
 HH_FAMILY_NOTIFIER_V880:{familyEvidence:async()=>{probes++;return f}},shoDropboxCheck:async()=>b,shoAgendaCheck:async()=>'ok'});
 vm.runInNewContext(src('central-connect.js'),{window:w,document:doc,URLSearchParams,AbortController,MutationObserver:class{observe(){}},setTimeout,clearTimeout});
 lamp.click();lamp.click();await new Promise(r=>setImmediate(r));
 assert.equal(probes,1);assert.equal(ota,0);assert.equal(lamp.dataset.central,'green');
 assert.equal(repairs,expected);
 parts['.auto'].onclick();assert.equal(w.localStorage.getItem('sho-cc-auto-fix-v1'),'off');
 events.online();await new Promise(r=>setTimeout(r,410));assert.equal(probes,1);
 await parts['.retry'].onclick();assert.equal(probes,2);assert.equal(repairs,2*expected);
 parts['.auto'].onclick();await new Promise(r=>setTimeout(r,410));assert.equal(probes,3);assert.equal(repairs,2*expected);
 assert.equal(w.localStorage.getItem('sho-cc-auto-fix-v1'),'on');
 assert.equal(parts['.gpsAuto'].textContent,'GPS Self Healing · KI');
 if(search.includes('monika'))assert.equal(parts['.gpsAuto'].hidden,true);
 else{
  w.confirm=()=>assert.fail('GPS toggle must not prompt');
  parts['.gpsAuto'].onclick();
  assert.equal(w.localStorage.getItem('sho-gps-healing-v1'),'on');
  let action;
  w.shoFixAll=async(...args)=>{action=args[4];return []};
  await new Promise(r=>setTimeout(r,420));assert.equal(action,'auto');
  parts['.gpsAuto'].onclick();assert.equal(w.localStorage.getItem('sho-gps-healing-v1'),'off');
 }
 parts['.ota'].onclick();assert.equal(ota,1);
 events.offline();assert.equal(lamp.dataset.central,'unknown');
});
}
test('unmarked launcher and non-pilot native owner keep original indicator',()=>{
 for(const search of ['','?sh9native=1&hhOwner=monika&ccpilot=1']){
  const {w,doc,load}=harness();w.location.search=search;w.HTMLDialogElement=class{};
  load('central-connect.js');assert.equal(doc.getElementById('sh9OtaIndicatorV1043').dataset.central,undefined)
 }
});
