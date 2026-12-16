'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
const src=fs.readFileSync(path.join(__dirname,'../fix-all.js'),'utf8');
function fixture(){
 const p='monika',id='android-A',cloud={ids:{monika:id},reports:{monika:{
 buildCode:55,remoteAdminAllowed:true,familyGuardGpsAutoRestarts:true,familyGuardBackgroundPermission:true,capabilities:['health','gps_repair']}}};
 const rows={registry:'ok',dropbox:'ok',vault:'ok',google:'ok',remotemonika:'ok',gpsmonika:'stopped',healthmonika:'stale'};
 const saved={'hh-dropbox-token-v2':JSON.stringify({access_token:'test',expires_at:Date.now()+60000,refresh_token:'mock'})};
 const writes=[],q={},ctrl=new AbortController();
 const w={localStorage:{getItem:k=>saved[k]},confirm:()=>true,crypto:{randomUUID:()=> 'fixture'},fetch:async(url,opts)=>{
  if(url.endsWith('/upload')){writes.push(opts);return {ok:true}}
  const a=JSON.parse(opts.headers['Dropbox-API-Arg']).path.includes('/status/')?q.status:q.cmd;
  return a?{ok:true,json:async()=>a,headers:{get:()=>'{"rev":"abc"}'}}:{status:409,json:async()=>({error:{path:{'.tag':'not_found'}}})};
 }};
 vm.runInNewContext(src,{window:w});
 return {rows,cloud,writes,saved,q,w,ctrl,run:async cb=>w.shoFixAll(rows,cloud,async()=>{cb?.();return {rows,b:cloud}},ctrl.signal),
 old:{schema:'healthhub.orchestrator.command/1',targetDeviceId:id,profileScope:p,commandId:'old',expiresAt:new Date(Date.now()+60000).toISOString()}}
}
test('one conditional request per phone and both eligible scopes',async()=>{
 const h=fixture();assert.equal((await h.run())[0].status,'queued');assert.equal(h.writes.length,1);
 assert.deepEqual(JSON.parse(h.writes[0].body).scopes,['gps_repair','health']);
 assert.equal(JSON.parse(h.writes[0].headers['Dropbox-API-Arg']).mode,'add')
});
test('planned scope cannot be expanded after recheck',async()=>{
 const h=fixture();h.rows.gpsmonika='ok';await h.run(()=>h.rows.gpsmonika='stale');assert.equal(h.writes.length,0)
});
test('revoked location stays off',async()=>{
 const h=fixture();h.cloud.reports.monika.familyGuardGpsAutoRestarts=false;await h.run();
 assert.deepEqual(JSON.parse(h.writes[0].body).scopes,['health'])
});
test('combined health and authorized GPS repair needs no duplicate prompt',async()=>{
 const h=fixture();h.w.confirm=()=>assert.fail('unexpected prompt');await h.run();
 assert.deepEqual(JSON.parse(h.writes[0].body).scopes,['gps_repair','health']);
});
test('blocked on registry conflict, missing permission or switched account',async()=>{
 for(const mode of ['mismatch','permission','readonly','switch','offline']){
 const h=fixture();
 if(mode==='mismatch')h.rows.registry='mismatch';
 if(mode==='permission')h.cloud.reports.monika.remoteAdminAllowed=false;
 if(mode==='readonly')h.saved['hh-dropbox-readonly-reconcile-v1']='1';
 if(mode==='offline')h.ctrl.abort();
 await h.run(()=>{if(mode==='switch')delete h.saved['hh-dropbox-token-v2']});assert.equal(h.writes.length,0)
 }
});
test('never replaces pending request',async()=>{const h=fixture();h.q.cmd=h.old;assert.equal((await h.run())[0].status,'busy');assert.equal(h.writes.length,0)});
test('expired request is replaced only against exact revision',async()=>{
 const h=fixture();h.q.cmd={...h.old,expiresAt:new Date(100).toISOString()};await h.run();
 assert.deepEqual(JSON.parse(h.writes[0].headers['Dropbox-API-Arg']).mode,{'.tag':'update',update:'abc'})
});

test('manual health sync skips prompt and rechecks authorization',async()=>{
 const h=fixture();h.rows.gpsmonika='ok';h.w.confirm=()=>assert.fail('unexpected prompt');
 assert.equal((await h.run())[0].status,'queued');
 assert.deepEqual(JSON.parse(h.writes[0].body).scopes,['health']);
 const r=fixture();r.rows.gpsmonika='ok';r.w.confirm=()=>assert.fail('unexpected prompt');
 await r.run(()=>r.cloud.reports.monika.remoteAdminAllowed=false);assert.equal(r.writes.length,0);
});
test('authorized GPS alone skips duplicate prompt',async()=>{
 const h=fixture();h.rows.healthmonika='ok';let calls=0;h.w.confirm=()=>{calls++;return false};
 await h.run();assert.equal(calls,0);assert.equal(h.writes.length,1);
 assert.deepEqual(JSON.parse(h.writes[0].body).scopes,['gps_repair']);
});

function gpsFixture(approved=true){
 const h=fixture(),a=h.cloud.reports.monika;
 a.familyGuardNativeGpsActive=false;a.familyGuardGpsAutoRestarts=approved;
 a.familyGuardUploadStatus=approved?'uploaded':'revoked';a.capabilities.push('gps_resume_request');
 h.w.confirm=()=>assert.fail('unexpected manual dialog');
 h.send=(mode,cb)=>h.w.shoFixAll(h.rows,h.cloud,async()=>{cb?.();return {rows:h.rows,b:h.cloud}},h.ctrl.signal,mode);
 return h
}
test('automatic GPS repair is scoped to an unexpected stop only',async()=>{
 const h=gpsFixture();await h.send('auto');
 assert.deepEqual(JSON.parse(h.writes[0].body).scopes,['gps_repair']);
 for(const patch of [{familyGuardNativeGpsActive:true},{familyGuardGpsAutoRestarts:false},{familyGuardBackgroundPermission:false},{familyGuardUploadStatus:'revoked'},{remoteAdminAllowed:false}]){
  const g=gpsFixture();Object.assign(g.cloud.reports.monika,patch);await g.send('auto');assert.equal(g.writes.length,0)
 }
});
test('revocation permits only a targeted, explicitly requested notification with phone support',async()=>{
 const h=gpsFixture(false);await h.send('auto');await h.send('zsolt');assert.equal(h.writes.length,0);
 assert.equal(h.w.shoGpsRequestAvailable(h.rows,h.cloud,'monika'),true);
 await h.send('monika');assert.deepEqual(JSON.parse(h.writes[0].body).scopes,['gps_resume_request']);
 const g=gpsFixture(false);g.cloud.reports.monika.capabilities.pop();await g.send('monika');assert.equal(g.writes.length,0)
});
test('permission revoked during recheck and recent approved job both block duplicate writes',async()=>{
 const h=gpsFixture();await h.send('auto',()=>h.cloud.reports.monika.familyGuardGpsAutoRestarts=false);assert.equal(h.writes.length,0);
 const g=gpsFixture();g.q.cmd={...g.old,issuedAt:new Date(Date.now()-120000).toISOString(),scopes:['gps_repair']};
 g.q.status={deviceId:g.old.targetDeviceId,commandId:'old',profileScope:'monika',state:'done'};
 assert.equal((await g.send('auto'))[0].status,'cooldown');assert.equal(g.writes.length,0)
});

test('manual repair rechecks revocation without prompting or dispatching',async()=>{
 const h=gpsFixture();h.rows.healthmonika='ok';
 await h.run(()=>h.cloud.reports.monika.familyGuardUploadStatus='revoked');
 assert.equal(h.writes.length,0);
});
