'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const root=path.resolve(__dirname,'../..');
const read=p=>fs.readFileSync(path.join(root,p),'utf8');
const publicOta=JSON.parse(read('healthhub/data/bridge-ota.json'));
const deployedPrivateOta=JSON.parse(read('healthhub/data/bridge-private-ota.json'));
// Active rollout fixture preserves coverage of the original supported path.
const privateOta={...deployedPrivateOta,rolloutProfiles:['zsolt','monika']};
const scripts=['sh9/sh9-ota-indicator-v1043.js','sh9/sh9-ota-browser-v1067.js','sh9/cc-pilot/sh9-ota-browser-v1067.js'];
const privatePage='https://zsoltandmonika-cloud.github.io/berlet-app/sh9/connect-one/private-ota.html';
const install='healthhubconnect://settings?ota=install',check='healthhubconnect://settings?ota=check',settings='healthhubconnect://settings';
function scene(script,{build=76,owner='zsolt',advertisement=privateOta,age=0,publicRelease=publicOta}={}){
 const native=script===scripts[0],now=Date.now(),handlers={},events={},timers=[],calls=[];
 const ids=['sh9OtaIndicatorV1043','sh9OtaStateV1043','sh9OtaManualV1044','sh9OtaManualCloseV1044','sh9OtaManualStatusV1044','sh9OtaManualSettingsV1044','sh9OtaManualApkV1044','sh9OtaDeviceSelectV1067','sh9OtaRefreshV1067','sh9OtaConnectVaultV1067'];
 const label={textContent:''};
 const elements=Object.fromEntries(ids.map(id=>[id,{dataset:{state:'unknown'},hidden:true,href:'#',textContent:'',value:'',setAttribute(k,v){this[k]=v},querySelector(){return label},addEventListener(k,f){handlers[id+':'+k]=f},focus(){}}]));
 const storage=new Map([['hh-profile',owner==='monika'?'m':'z'],['sh9-ota-phone-v1067',owner],['hh-dropbox-token-v2',JSON.stringify({refresh_token:'fixture-refresh-token',access_token:'fixture-token',expires_at:now+3600000})]]);
 const store={getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)};
 const deviceId='android-fixture-123';
 const w={location:{search:native?'?sh9native=1&hhBuildCode='+build+'&hhOwner='+owner+'&hhServiceHealth=ok&hhServiceSeenAt='+now:''},sessionStorage:store,localStorage:store,setTimeout:(fn,ms)=>timers.push({fn,ms}),addEventListener:(k,f)=>events[k]=f,
 fetch:async(url,options={})=>{
  calls.push({url,options});
  if(url.endsWith('/bridge-ota.json'))return {ok:true,json:async()=>publicRelease};
  if(url.endsWith('/bridge-private-ota.json'))return advertisement===null?{ok:false,status:404}:{ok:true,json:async()=>advertisement};
  if(url==='https://content.dropboxapi.com/2/files/download'){
   const p=JSON.parse(options.headers['Dropbox-API-Arg']).path;
   if(p.endsWith('device-registry-v401.json'))return {ok:true,json:async()=>({schema:'healthhub.device_registry/1',activePhones:{[owner]:deviceId},archived:[]})};
   if(p.endsWith('/'+deviceId+'.json'))return {ok:true,json:async()=>({schema:'healthhub.orchestrator.device/1',deviceType:'android',deviceId,activeProfile:owner,buildCode:build,lastSeenAt:new Date(now-age).toISOString()})};
  }
  throw Error('unexpected network request '+url);
 }};
 const d={getElementById:k=>elements[k]||null,addEventListener:(k,f)=>events[k]=f,hidden:false};
 vm.runInNewContext(read(script),{window:w,document:d,URL,URLSearchParams,Date,Number,JSON,Math,Error,Array,Set,Object});
 return {elements,calls,handlers,timers,async settle(){for(let i=0;i<8;i++)await new Promise(r=>setImmediate(r))}};
}
test('public signed Build 76 bootstrap remains unchanged; private marker has no APK URL, hash, credentials, or owner identifiers',()=>{
 assert.equal(publicOta.versionCode,76);assert.equal(publicOta.version,'0.15.49');
 assert.deepEqual(Object.keys(privateOta).sort(),['applicationId','minBridgeCode','rolloutProfiles','schema','version','versionCode']);
 assert.equal(privateOta.versionCode,78);assert.equal(privateOta.version,'0.15.51');assert.equal(privateOta.minBridgeCode,76);
 assert.deepEqual(deployedPrivateOta.rolloutProfiles,[],'Build 78 advertisement is parked for both profiles');
 const home=read('sh9/index.html');
 assert.match(home,/sh9-ota-indicator-v1043\.js\?v=1067-native-only-1070-private-ota/);
 assert.match(home,/cc-pilot\/sh9-ota-browser-v1067\.js\?v=1067-browser-evidence-1071-private-handoff/);
});
for(const script of scripts){
 test(script+': deployed parked marker produces no private update on either phone',async()=>{
  for(const owner of ['zsolt','monika'])for(const build of [76,77,78]){
   const s=scene(script,{owner,build,advertisement:deployedPrivateOta});await s.settle();
   assert.equal(s.elements.sh9OtaIndicatorV1043.dataset.state,'ok');
   assert.equal(s.elements.sh9OtaIndicatorV1043.href,check);
   assert.equal(s.elements.sh9OtaManualApkV1044.hidden,true);
  }
 });
 test(script+': both profiles and bridge Builds 76/77 see Build 78 via existing indicator, never a direct APK',async()=>{
  for(const owner of ['zsolt','monika'])for(const build of [76,77]){
   const s=scene(script,{owner,build});await s.settle();
   const el=s.elements.sh9OtaIndicatorV1043;
   assert.equal(el.dataset.state,'update');
   assert.match(s.elements.sh9OtaStateV1043.textContent,/0\.15\.51/);
   assert.equal(el.href,script===scripts[0]?privatePage:settings);
   let prevented=false;
   s.handlers['sh9OtaIndicatorV1043:click']({preventDefault(){prevented=true}});
   if(script===scripts[0]){
    assert.equal(prevented,false);
    s.timers.find(t=>t.ms===1800).fn();
   }else{
    assert.equal(prevented,true,'private browser tap must not navigate to the public checker');
    assert.equal(s.elements.sh9OtaManualV1044.hidden,false);
    assert.match(s.elements.sh9OtaManualSettingsV1044.textContent,/Privát HH One frissítő/);
    assert.match(s.elements.sh9OtaManualStatusV1044.textContent,/0\.15\.51/);
    assert.match(s.elements.sh9OtaManualStatusV1044.textContent,/Privát HH One frissítés/);
    assert.notEqual(s.elements.sh9OtaManualSettingsV1044.href,check);
    assert.notEqual(s.elements.sh9OtaManualSettingsV1044.href,install);
    assert.equal(s.timers.some(t=>t.ms===1800),false);
   }
   assert.equal(s.elements.sh9OtaManualApkV1044.hidden,true);
   assert.equal(s.elements.sh9OtaManualApkV1044.href,'#');
   assert.equal(s.elements.sh9OtaManualSettingsV1044.href,script===scripts[0]?privatePage:settings);
   assert.equal(s.calls.filter(c=>c.url.includes('bridge-private-ota.json')).length,1);
   assert.equal(s.calls.filter(c=>c.url.includes('/2/files/download')).length,script===scripts[0]?0:2);
  }
 });
 test(script+': Build 75 uses original signed public bootstrap, 78 reports current',async()=>{
  const older=scene(script,{build:75});await older.settle();
  assert.equal(older.elements.sh9OtaIndicatorV1043.dataset.state,'update');
  assert.equal(older.elements.sh9OtaIndicatorV1043.href,install);
  assert.equal(older.calls.filter(c=>c.url.includes('bridge-private-ota.json')).length,0);
  const updated=scene(script,{build:78});await updated.settle();
  assert.equal(updated.elements.sh9OtaIndicatorV1043.dataset.state,'ok');
  assert.match(updated.elements.sh9OtaStateV1043.textContent,/kiadott build 78/);
 });
 test(script+': absent, invalid, wrong-profile and URL-injected private hints cannot offer private update',async()=>{
  for(const advertisement of [null,{...privateOta,rolloutProfiles:['monika']},{...privateOta,minBridgeCode:75},{...privateOta,versionCode:76},{...privateOta,versionCode:'78'},{...privateOta,downloadUrl:'https://invalid.example/a.apk'},{...privateOta,rolloutProfiles:['zsolt','zsolt']}]) {
   const s=scene(script,{advertisement});await s.settle();
   assert.equal(s.elements.sh9OtaIndicatorV1043.dataset.state,'ok');
   assert.equal(s.elements.sh9OtaIndicatorV1043.href,check);
   assert.equal(s.elements.sh9OtaManualApkV1044.hidden,true);
  }
 });
 if(script!==scripts[0])test(script+': stale physical device evidence remains unknown',async()=>{
  const s=scene(script,{age:21*60000});await s.settle();
  assert.equal(s.elements.sh9OtaIndicatorV1043.dataset.state,'unknown');
  assert.equal(s.calls.filter(c=>c.url.includes('bridge-private-ota.json')).length,0);
 });
}
