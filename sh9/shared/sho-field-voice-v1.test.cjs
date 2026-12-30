'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const path=require('node:path');
const read=p=>fs.readFileSync(path.resolve(__dirname,'../..',p),'utf8');
const source=read('sh9/shared/sho-field-voice-v1.js');
function harness(){
 const events={},docEvents={},attrs={},messages=[],states=[],classes=new Set();
 let prof='z',sid='session-1',turn=null,refreshes=0,mounts=0,changed=0;
 const token=()=> 'x.'+Buffer.from(JSON.stringify({session_id:sid})).toString('base64url')+'.x';
 const client={auth:{getSession:async()=>({data:{session:{user:{id:'qa'},access_token:token()}}}),getUser:async()=>({data:{user:{id:'qa'}}}),onAuthStateChange(){}}};
 const button={isConnected:true,classList:{toggle:(k,v)=>v?classes.add(k):classes.delete(k)},setAttribute:(k,v)=>{attrs[k]=v}};
 const input={tagName:'INPUT',value:'A B',selectionStart:2,selectionEnd:3,maxLength:20,isConnected:true,readOnly:false,dispatchEvent(){changed++},setSelectionRange(a,b){this.selectionStart=a;this.selectionEnd=b}};
 const document={currentScript:{src:'https://example.test/berlet-app/sh9/shared/sho-field-voice-v1.js'},hidden:false,createElement:()=>({parentElement:null,remove(){this.parentElement=null}}),body:{append(node){node.parentElement=this;this.node=node}},addEventListener:(k,fn)=>{docEvents[k]=fn}};
 const window={atob,localStorage:{getItem:()=>prof},HH_CENTRAL_VAULT:{publishableKey:'QA_ONLY'},SHOCostGauge:{attach(){mounts++;return {stop(){},refresh(){refreshes++}}}},addEventListener:(k,fn)=>{events[k]=fn}};
 vm.runInNewContext(source,{window,document,URL,Event:class Event{constructor(type,opts){this.type=type;this.bubbles=opts?.bubbles}}});
 const begin=({getIdentity,isCurrent,onState})=>{
  let resolve,reject;const finished=new Promise((a,b)=>{resolve=a;reject=b});
  turn={finished,stop(){resolve('alma')},cancel(){reject(Error('voice_cancelled'))},resolve,reject,ready:getIdentity().then(id=>{assert.equal(id.owner,'qa');assert.ok(isCurrent(id));onState('recording')})};
  return turn;
 };
 const bind=()=>window.SHOFieldVoice.bind({button,input,client:()=>client,report:t=>messages.push(t),onBusy:v=>states.push(v),begin});
 return {window,document,events,docEvents,attrs,classes,input,button,client,bind,get turn(){return turn},get changed(){return changed},get mounts(){return mounts},get refreshes(){return refreshes},states,messages,setProfile:v=>{prof=v},setSession:v=>{sid=v}};
}
test('insertion preserves unselected content and rejects overflow',()=>{const h=harness();const insert=h.window.SHOFieldVoice.insert;assert.equal(insert({value:'A B C',start:2,end:3,max:30,transcript:'alma'}),'A alma C');assert.throws(()=>insert({value:'A',start:1,end:1,max:2,transcript:'abc'}),/voice_field_limit/);assert.throws(()=>insert({value:'A',start:-1,end:1,max:20,transcript:'abc'}),/voice_field_changed/)});
test('explicit stop inserts text once and refreshes the common gauge',async()=>{const h=harness(),control=h.bind(),pending=control.toggle();await h.turn.ready;assert.equal(h.input.readOnly,true);assert.equal(h.attrs['aria-pressed'],'true');await control.toggle();await pending;assert.equal(h.input.value,'A alma');assert.equal(h.changed,1);assert.equal(h.input.readOnly,false);assert.equal(h.attrs['aria-pressed'],'false');assert.equal(h.mounts,1);assert.equal(h.refreshes,1)});
test('profile and session changes discard stale transcription',async()=>{for(const mode of ['profile','session']){const h=harness(),c=h.bind(),pending=c.toggle();await h.turn.ready;if(mode==='profile')h.setProfile('m');else h.setSession('session-2');h.turn.resolve('nem szabad');await pending;assert.equal(h.input.value,'A B');assert.equal(h.changed,0);assert.equal(h.input.readOnly,false)}});
test('cancel hides recording state without writing',async()=>{const h=harness(),c=h.bind(),pending=c.toggle();await h.turn.ready;h.docEvents.visibilitychange();h.document.hidden=true;h.docEvents.visibilitychange();await pending;assert.equal(h.input.value,'A B');assert.equal(h.changed,0);assert.equal(h.attrs['aria-pressed'],'false')});
test('each migrated surface loads the same voice and cost assets',()=>{for(const p of ['sh9/shopping/smart-list.html','sh9/smart-notes/index.html','sh9/family-hub/index.html','healthhub/guardian/index.html','sh9/smart-travel/taxi/index.html']){const html=read(p);assert.match(html,/sho-global-cost-gauge-v1\.js/);assert.match(html,/sho-field-voice-v1\.js/)}});

test('single credit meter moves into and out of an eligible modal without duplicate attachment',()=>{
 const h=harness();const modal={isConnected:true,open:true,append(node){node.parentElement=this;this.node=node}};
 h.window.SHOFieldVoice.mountGauge(h.client,modal);
 const meter=modal.node;assert.ok(meter);assert.equal(meter.parentElement,modal);assert.equal(h.mounts,1);
 modal.open=false;h.window.SHOFieldVoice.mountGauge(h.client,modal);
 assert.equal(h.document.body.node,meter);assert.equal(meter.parentElement,h.document.body);assert.equal(h.mounts,1);
});

test('release guards keep task, note and Taxi actions out of an active dictation',()=>{
 const task=read('sh9/family-hub/family-tasks-v880.js');
 const note=read('sh9/smart-notes/index.html');
 const taxi=read('sh9/smart-travel/taxi/taxi-route-v8-fare-map.js');
 assert.match(task,/if\(titleVoiceBusy\)/);
 assert.match(task,/if\(statusNoteRecognition\)/);
 assert.match(note,/async function save\(archive=null\)\{if\(recognition\)/);
 assert.match(note,/if\(busy\|\|recognition\)\{scheduleSave\(\)/);
 assert.match(note,/profile===\(localStorage\.getItem\('hh-profile'\)==='m'\?'monika':'zsolt'\)/);
 assert.match(taxi,/valid:\(\)=>dialog\.open/);
 assert.match(taxi,/gaugeHost:\(\)=>dialog\.open\?dialog:null/);
 assert.match(taxi,/dialog\.addEventListener\('close'/);
 assert.match(taxi,/tx-mic\[aria-pressed="true"\]/);
});
