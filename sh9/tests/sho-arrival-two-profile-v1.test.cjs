'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve(__dirname,'../..');
const read=p=>fs.readFileSync(path.join(root,p),'utf8');
const config=require('../notification-center/notification-arrival-config-v1.js');
const client=read('sh9/notification-center/notification-push-v3.js');
const tick=read('supabase/functions/hh-bkk-live-v793-preview/smart-arrival-background-tick-v1.mjs');
const dispatch=read('supabase/functions/hh-bkk-live-v793-preview/smart-arrival-dispatch-poc-v1.mjs');
const scope=read('supabase/functions/hh-bkk-live-v793-preview/arrival-tram-pilot-scope-v1.mjs');
const migration=read('supabase/migrations/20261205214500_sho_arrival_260_both_directions_v1.sql');

test('Smart Arrival pilot accepts both authorized family profiles and rejects unknown profiles',()=>{
 const rule={routeKey:'bus:260',direction:1,stopId:'F00630',trigger:'arrival',repeat:'once'};
 assert.equal(config.pilotScope(rule,'zsolt'),'');
 assert.equal(config.pilotScope(rule,'monika'),'');
 const reverse={...rule,direction:0,stopId:'F00631'};
 assert.equal(config.pilotScope(reverse,'zsolt'),'');
 assert.equal(config.pilotScope(reverse,'monika'),'');
 assert.match(config.pilotScope({...reverse,stopId:'F00630'},'monika'),/Óbudai rendelőintézet/);
 assert.match(config.pilotScope(reverse,'external'),/érvényes Family Guard profilt/);
});

test('Monika can arm a current 260 window while the expired tram pilot stays closed',()=>{
 const now=Date.parse('2026-12-05T20:03:00Z');
 const bus={routeKey:'bus:260',direction:1,stopId:'F00630',trigger:'arrival',repeat:'once',date:'2026-12-05',start:'21:05',end:'22:05'};
 const result=config.pilotWindow(bus,'monika',now);
 assert.deepEqual(result,{start:'2026-12-05T20:05:00.000Z',end:'2026-12-05T21:05:00.000Z'});
 const reverse={...bus,direction:0,stopId:'F00631'};
 assert.deepEqual(config.pilotWindow(reverse,'monika',now),result);
 const tram={...bus,routeKey:'tram:17',direction:1,stopId:'F00590'};
 assert.match(config.pilotWindow(tram,'monika',now).error,/13:00-kor lezárul/);
});

test('browser control follows the active profile but never accepts arbitrary profile keys',()=>{
 assert.match(client,/!\['zsolt','monika'\]\.includes\(target\)/);
 assert.match(client,/const target=profile\(\)/);
 assert.doesNotMatch(client,/target!==['"]zsolt['"]/);
});

test('server scheduler and dispatch accept both profiles; delivery remains profile/device bound',()=>{
 assert.match(tick,/!\['zsolt','monika'\]\.includes\(a\.profile\)/);
 assert.match(dispatch,/!\["zsolt","monika"\]\.includes\(activation\.profile\)/);
 assert.match(dispatch,/if\(!await authorize\(activation\)\)/);
 assert.match(scope,/directionId===0/);
 assert.match(migration,/d\.user_id=u and d\.endpoint=p_endpoint and d\.enabled and d\.last_test_at is not null/);
 assert.match(migration,/profile_key=owner_profile and device_id=dev/);
 assert.match(migration,/values\(p_id,u,owner_profile,dev/);
 assert.doesNotMatch(migration,/profile_key\s*=\s*'zsolt'/);
 assert.match(migration,/F00631/);
 assert.match(migration,/F00570/);
 assert.match(migration,/pilot_direction/);
 assert.match(migration,/p_direction=0 and p_stop in \('F00631','F00570'\)/);
});

test('Simplified activation controls preserve explicit server acknowledgement and shared profile scope',()=>{
 const ui=read('sh9/notification-center/notification-arrival-config-v1.js');
 const html=read('sh9/notification-center/index.html');
 assert.doesNotMatch(ui,/Terv bekapcsolása|Pilot indítása/);
 assert.doesNotMatch(html,/Szerverpilot · 260-as/);
 assert.match(ui,/if\(x\.requested&&!scheduleWindow\(x,current\)\.error\)\{void control\(x,'arm'\)\}/);
 assert.match(ui,/Mentve · háttérfigyelés nem aktív/);
 assert.match(ui,/acceptState\(owner,record,data\)/);
 assert.match(ui,/control\(x,'cancel'\)/);
 assert.match(html,/Bekapcsolás mentéskor/);
 assert.match(html,/v=13-manage-without-push/);
});

test('Both profiles can create a seven-hour daily rule and an overnight weekday rule',()=>{
 const daily={routeKey:'bus:260',direction:1,stopId:'F00630',trigger:'arrival',repeat:'daily',date:'',start:'09:17',end:'16:17'};
 for(const owner of ['zsolt','monika']){
  assert.deepEqual(config.scheduleWindow(daily,owner),{repeat:'daily',date:null,startTime:'09:17',endTime:'16:17'});
  assert.deepEqual(config.scheduleWindow({...daily,repeat:'weekdays',start:'22:00',end:'06:00'},owner),{repeat:'weekdays',date:null,startTime:'22:00',endTime:'06:00'});
 }
 assert.ok(config.scheduleWindow(daily,'external').error);
 assert.ok(config.scheduleWindow({...daily,start:'99:17'},'zsolt').error);
 assert.ok(config.scheduleWindow({...daily,end:'09:17'},'zsolt').error);
 assert.ok(config.scheduleWindow({...daily,routeKey:'tram:17',stopId:'F00590'},'zsolt').error);
 const future={...daily,repeat:'once',date:'2026-12-10'};
 assert.deepEqual(config.scheduleWindow(future,'monika',Date.parse('2026-12-06T08:00:00Z')),{repeat:'once',date:'2026-12-10',startTime:'09:17',endTime:'16:17'});
 assert.ok(config.scheduleWindow(future,'monika',Date.parse('2026-12-11T08:00:00Z')).error);
 assert.match(client,/if\(scheduled\)body\.p_profile=target/);
 assert.match(client,/scheduled\?'sho_arrival_control_v3'/);
 assert.match(client,/data\.profile!==target/);
});

test('Status refresh and editing do not request re-activation',()=>{
 const ui=read('sh9/notification-center/notification-arrival-config-v1.js');
 assert.doesNotMatch(ui,/Bekapcsolás újra/);
 assert.match(ui,/arrivalControl\('status'/);
 assert.match(ui,/arrivalControl\('edit'/);
 assert.match(ui,/activationId:previous\.activationId,controlVersion:3,requested:true/);
 assert.match(ui,/render\(\);void refreshStates\(true\);/);
 assert.match(ui,/watching:'🟢 Figyelés aktív',scheduled:'🟠 Ütemezve'/);
 assert.match(ui,/if\(current!==owner\|\|profile\(\)!==owner\|\|busy\)break/);
 assert.match(ui,/previous\.controlVersion===3&&remoteState\(previous\)==='armed'/);
});

test('all current 260 stop variants are selectable and supported in both directions',async()=>{
 const net=JSON.parse(read('healthhub/guardian/bkk-network-v806.json'));
 const bus=net.routes.filter(r=>r.id==='260'&&r.mode==='bus');
 const catalog=config.catalog({...net,routes:bus});
 const scope=await import('../../supabase/functions/hh-bkk-live-v793-preview/arrival-tram-pilot-scope-v1.mjs');
 for(const direction of [0,1]){
  const expected=[...new Set(bus.filter(r=>Number(r.direction)===direction).flatMap(r=>r.stops.map(s=>s[0])))].sort();
  const actual=catalog.find(r=>r.routeKey==='bus:260'&&r.direction===direction).stops.map(s=>s.id).sort();
  assert.deepEqual(actual,expected);
  for(const stopId of expected){
   const rule={routeKey:'bus:260',direction,stopId,trigger:'arrival',repeat:'daily',start:'07:00',end:'09:00'};
   assert.equal(config.scheduleWindow(rule,'zsolt').error,undefined,stopId);
   assert.equal(config.scheduleWindow(rule,'monika').error,undefined,stopId);
   assert.equal(scope.busScope({...rule,directionId:direction}),true,stopId);
  }
 }
 assert.equal(scope.busScope({routeKey:'bus:260',directionId:1,stopId:'F00618'}),false);
 assert.equal(scope.busScope({routeKey:'bus:260',directionId:0,stopId:'F00617'}),false);
 assert.equal(scope.busScope({routeKey:'bus:260',directionId:1,stopId:'invalid'}),false);
});

async function fixture(ui,client){
 const assert=(ok,message)=>{if(!ok)throw Error(message)};
 const wait=()=>new Promise(r=>setTimeout(r,0)),id="00000000-0000-4000-8000-000000000001";
 const args={id,version:3,route:"bus:260",direction:1,stop:"F00617",trigger:"arrival",repeat:"daily",startTime:"07:30",endTime:"10:00"};
 const begin=client.indexOf("async function arrivalControl(action,args){"),end=client.indexOf("\nw.SHO_WEBPUSH_V3=",begin);
 assert(begin>=0&&end>begin,"client function found");
 const calls=[];
 const api={auth:{getUser:async()=>({data:{user:{id:"fixture"}}})},rpc:async(name,body)=>{calls.push({name,body});return {data:{ok:true,state:"not_found"}}}};
 const control=new Function("profile","supports","w","bounded","getClient","currentSubscription","requireTramWorker",client.slice(begin,end)+"\nreturn arrivalControl;")(()=> "zsolt",()=>true,{Notification:{permission:"granted"}},async(_,fn)=>fn(),async()=>api,async()=>null,()=>{throw Error("unexpected tram")});
 for(const action of ["status","edit","cancel"])await control(action,args);
 assert(calls.length===3&&calls.every(x=>x.body.p_endpoint===null&&x.body.p_profile==="zsolt"),"management RPC does not require push");
 try{await control("arm",args);throw Error("arm unexpectedly accepted")}catch(e){assert(e.message==="missing_subscription","arm still requires push")}
 class Node{constructor(tag){this.tagName=tag;this.children=[];this.handlers={};this.textContent="";this.value="";this.hidden=true;this.disabled=false}append(...nodes){this.children.push(...nodes)}replaceChildren(){this.children=[]}addEventListener(k,fn){this.handlers[k]=fn}setAttribute(){}}
 async function scenario(kind){
  const nodes=new Map(),storage=new Map(),log=[];
  const get=id=>{if(!nodes.has(id))nodes.set(id,new Node(id));return nodes.get(id)};
  const key="sho-arrival-drafts-v1-zsolt";
  storage.set(key,JSON.stringify([{id:"draft",activationId:id,controlVersion:3,routeKey:"bus:260",routeLabel:"260 · Busz",direction:1,stopId:"F00617",stopName:"ATI",headsign:"Harsánylejtő",trigger:"arrival",repeat:"daily",start:"07:30",end:"10:00",requested:true}]));
  const data={ok:true,id,profile:"zsolt",state:"armed",phase:"device_pending",routeKey:"bus:260",directionId:1,stopId:"F00617",trigger:"arrival",repeat:"daily",startTime:"07:30",endTime:"10:00"};
  const win={localStorage:{getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,v)},SHO_WEBPUSH_V3:{arrivalControl:async(action)=>{log.push(action);if(action==="cancel"){if(kind==="cancel-fails")throw Error("arrival_gateway");return {...data,state:"cancelled"}}return kind==="missing"?{ok:true,state:"not_found"}:data}},addEventListener(){},setInterval(){},confirm:()=>true};
  const doc={getElementById:get,createElement:t=>new Node(t),addEventListener(){},hidden:false};
  new Function("window","document",ui)(win,doc);await wait();
  const flatten=n=>[n,...n.children.flatMap(flatten)],button=t=>flatten(get("ncArrivalListV1")).find(n=>n.tagName==="button"&&n.textContent===t);
  assert(button("Szerkesztés")&&!button("Szerkesztés").disabled,"edit unlocked "+kind);
  assert(button("Törlés")&&!button("Törlés").disabled,"delete unlocked "+kind);
  if(kind!=="missing")assert(button("Kikapcsolás")&&!button("Kikapcsolás").disabled,"cancel unlocked");
  button("Törlés").handlers.click();await wait();await wait();
  const remaining=JSON.parse(storage.get(key));
  assert(kind==="cancel-fails"?remaining.length===1:remaining.length===0,"correct local retention "+kind);
  assert(kind==="missing"?!log.includes("cancel"):log.includes("cancel"),"server cancel before local delete "+kind);
 }
 await scenario("missing");await scenario("paused");await scenario("cancel-fails");
 return {managementWithoutSubscription:true,armStillVerified:true,missingRuleUnlocked:true,pausedRuleUnlocked:true,serverCancelBeforeDelete:true,failedCancelPreservesDraft:true};
}
test('SmartArrival management is independent of push; server cancel precedes local delete',async()=>{await fixture(read('sh9/notification-center/notification-arrival-config-v1.js'),client)});
