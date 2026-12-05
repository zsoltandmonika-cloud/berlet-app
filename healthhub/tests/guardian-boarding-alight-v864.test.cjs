/* Family Guard v864: one primary button becomes Leszálltam after boarding. */
'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const source=readFileSync(join(__dirname,'../guardian/guardian-active-transit-v862.js'),'utf8');
const html=readFileSync(join(__dirname,'../guardian/index.html'),'utf8');

function mobile(options={}){
 const callbacks=new Map(),nodes=new Map(),store=new Map(),events=[];
 const ids=['hhActiveTransitPanelV862','hhActiveTransitBoardV862',
  'hhActiveTransitStopV862','hhActiveTransitCurrentV862',
  'hhActiveTransitStatusV862','hhActiveTransitSelectV862'];
 if(options.skipInit)ids.splice(ids.indexOf('hhActiveTransitPanelV862'),1);
 for(const id of ids){
  nodes.set(id,{hidden:false,textContent:'',
   addEventListener(type,fn){callbacks.set(id+':'+type,fn)}});
 }
 const w={
  localStorage:{getItem:()=>options.profile||'m'},
  sessionStorage:{getItem:key=>store.get(key)||null,
   setItem:(key,val)=>store.set(key,val),removeItem:key=>store.delete(key)},
  HH_GUARDIAN_LIVE_V785:{
   boundProfile:options.boundProfile===undefined?'monika':options.boundProfile,
   authenticated:!!options.authenticated,familyAuthorized:!!options.familyAuthorized,
   getClient:()=>options.client||null
  },
  document:{readyState:'complete',hidden:false,
   getElementById:id=>nodes.get(id)||null,addEventListener(){}},
  CustomEvent:class{constructor(type){this.type=type}},
  dispatchEvent:ev=>events.push(ev.type),addEventListener(){},setInterval(){}
 };
 const mod={exports:{}};
 new Function('window','module',source)(w,mod);
 return {
  api:mod.exports,button:nodes.get('hhActiveTransitBoardV862'),
  cancel:nodes.get('hhActiveTransitStopV862'),
  press:()=>callbacks.get('hhActiveTransitBoardV862:click')(),
  store,events
 };
}
function serverClient(rows){
 return {from(){
  return {
   select(){return {eq(_field,key){return {maybeSingle:async()=>({data:rows.get(key)||null,error:null})}}}},
   delete(){return {eq(_field,key){return {select:async()=>{
    const row=rows.get(key);if(row)rows.delete(key);
    return {data:row?[{profile_key:key}]:[],error:null};
   }}}}}
  };
 }};
}

test('boarding on own phone changes the SAME primary button to Leszálltam, then clears status',()=>{
 const phone=mobile();
 assert.equal(phone.button.textContent,'🚋 Felszálltam');
 assert.equal(phone.api.choose('19','tram','manual',true),true);
 assert.equal(phone.button.textContent,'🚏 Leszálltam');
 assert.equal(phone.cancel.hidden,true,'no redundant second end-trip button when boarded');
 assert.equal(phone.api.getStatus('monika').route,'19');
 phone.press();
 assert.equal(phone.button.textContent,'🚋 Felszálltam');
 assert.equal(phone.api.getStatus('monika'),null);
 assert.equal(phone.cancel.hidden,true);
 assert.equal(phone.store.has('hh-guardian-active-transit-v862'),false);
 assert.ok(phone.events.includes('hh-guardian-active-transit-updated-v862'));
});

test('planned route remains confirmable, then the same button ends it',()=>{
 const phone=mobile();
 assert.equal(phone.api.choose('260','bus','planned',false),true);
 assert.equal(phone.button.textContent,'🚋 Felszálltam a 260-re');
 assert.equal(phone.cancel.hidden,false,'planned trip can be cancelled');
 phone.press();
 assert.equal(phone.api.getStatus('monika').onboard,true);
 assert.equal(phone.button.textContent,'🚏 Leszálltam');
 phone.press();
 assert.equal(phone.api.getStatus('monika'),null);
 assert.equal(phone.button.textContent,'🚋 Felszálltam');
});

test('server-only active trip can be ended and removed for the selected family profile',async()=>{
 const started=Date.now()-60000;
 const row={profile_key:'zsolt',route_id:'260',mode:'bus',selection:'planned',
  onboard:true,started_at:new Date(started).toISOString(),
  expires_at:new Date(started+2*3600000).toISOString()};
 const rows=new Map([['zsolt',row]]);
 const phone=mobile({profile:'z',boundProfile:null,authenticated:true,
  familyAuthorized:true,client:serverClient(rows),skipInit:true});
 await phone.api.refresh();
 assert.equal(phone.api.getStatus('zsolt').route,'260');
 assert.equal(await phone.api.stop(),true);
 assert.equal(rows.has('zsolt'),false);
 assert.equal(phone.api.getStatus('zsolt'),null);
});
test('a device bound to the other profile cannot end that profile server trip',async()=>{
 const started=Date.now()-60000;
 const row={profile_key:'zsolt',route_id:'260',mode:'bus',selection:'planned',
  onboard:true,started_at:new Date(started).toISOString(),
  expires_at:new Date(started+2*3600000).toISOString()};
 const rows=new Map([['zsolt',row]]);
 const phone=mobile({profile:'z',boundProfile:'monika',authenticated:true,
  familyAuthorized:true,client:serverClient(rows),skipInit:true});
 await phone.api.refresh();
 assert.equal(await phone.api.stop(),false);
 assert.equal(rows.has('zsolt'),true);
});
test('production uses v865 cache-busted existing route and keeps authenticated family delete',()=>{
 assert.match(html,/guardian-active-transit-v862\.js\?v=865-server-backed-stop-profile-switch/);
 assert.match(source,/if\(pending\?\.onboard\)\{stop\(\);return;\}/);
 assert.match(source,/if\(stopBtn\)stopBtn\.hidden=!!state\?\.onboard/);
 assert.match(source,/\.delete\(\)[\s\S]*\.eq\('profile_key',which\)\.select\('profile_key'\)/);
 assert.match(source,/live\?\.familyAuthorized/);
 assert.match(source,/hh-guardian-transit-explicit-selection-v862/);
 assert.doesNotMatch(source,/watchPosition\(/);
});
