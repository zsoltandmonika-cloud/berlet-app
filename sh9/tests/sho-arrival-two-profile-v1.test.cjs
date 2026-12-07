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
 assert.match(html,/v=11-auto-status-edit/);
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
