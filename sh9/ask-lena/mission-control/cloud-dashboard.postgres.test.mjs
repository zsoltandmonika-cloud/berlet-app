// CI-only actual PostgreSQL query and HTTP boundary. Synthetic identities,
// local random bearer credential, no production auth or provider calls.
import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createServer} from 'node:http';
import {randomBytes} from 'node:crypto';
import {createDashboardHandler,dashboardSQL} from './cloud-dashboard.mjs';
const container=process.env.PG_CONTAINER;
const a='20000000-0000-4000-8000-000000000001',b='20000000-0000-4000-8000-000000000002',c='20000000-0000-4000-8000-000000000003';
const psql=sql=>execFileSync('docker',['exec','-i',container,'psql','-X','-qAt','-v','ON_ERROR_STOP=1','-U','postgres','-d','mission_control_test'],{input:sql,encoding:'utf8'}).trim();
test('actual PostgreSQL owner-filtered dashboard over loopback HTTP',async()=>{
 if(!container)throw Error('CI disposable PostgreSQL required');
 psql(`set role service_role;
 insert into sho_mc_private.projects(id,owner_id,name) values
 ('10000000-0000-4000-8000-000000000001','${a}','Synthetic A'),('10000000-0000-4000-8000-000000000002','${b}','Synthetic B');
 insert into sho_mc_private.missions(id,owner_id,project_id,scope,canonical)
 select m,p.owner_id,p.id,s,s::text from sho_mc_private.projects p
 cross join lateral (select case when p.owner_id='${a}' then '30000000-0000-4000-8000-000000000001'::uuid else '30000000-0000-4000-8000-000000000002'::uuid end m) x
 cross join lateral (select jsonb_build_object('missionId',m::text,'projectId',p.id::text,'name',p.name,'engine','hybrid','extraBudgetHuf',0,'milestones',jsonb_build_array(jsonb_build_object('name','Review'))) s) y;
 select sho_mc_private.approve('${a}','30000000-0000-4000-8000-000000000001',0,(select canonical from sho_mc_private.missions where owner_id='${a}'));
 `);
 const tokens=new Map([a,b,c].map(o=>[randomBytes(32).toString('base64url'),o]));
 const handler=createDashboardHandler({authenticate:async req=>{const ownerId=tokens.get(req.headers.authorization?.replace(/^Bearer /,''));return ownerId?{verified:true,ownerId}:null},query:async(sql,[owner])=>{
  assert.equal(sql,dashboardSQL);assert.ok([a,b,c].includes(owner));
  // psql PREPARE/EXECUTE adapter for disposable CI only; fixed allowlisted fixture UUIDs.
  const result=psql(`set role service_role; prepare mc_dashboard(uuid) as ${sql}; execute mc_dashboard('${owner}');`);
  return {rows:result?[{dashboard:JSON.parse(result)}]:[]};
 }});
 const server=createServer(async(req,res)=>{const r=await handler({method:req.method,path:req.url,headers:req.headers});res.writeHead(r.status,r.headers);res.end(r.body)});
 await new Promise((ok,no)=>{server.once('error',no);server.listen(0,'127.0.0.1',ok)});
 try{
  const origin='http://127.0.0.1:'+server.address().port;
  const get=async token=>{const r=await fetch(origin+'/api/mission-control/dashboard',{headers:token?{authorization:'Bearer '+token}:{}});return {status:r.status,data:await r.json()}};
  assert.equal((await get()).status,401);
  const [ta,tb,tc]=tokens.keys();const ra=await get(ta),rb=await get(tb),rc=await get(tc);
  assert.equal(ra.status,200);assert.equal(ra.data.mission.name,'Synthetic A');assert.equal(ra.data.mission.approved,true);assert.equal(ra.data.mission.events[0].kind,'approved');
  assert.equal(rb.data.mission.name,'Synthetic B');assert.equal(rb.data.mission.approved,false);assert.equal(rc.data.mission,null);
  assert.equal(ra.data.executionEnabled,false);
  const stop=psql(`set role service_role; select sho_mc_private.stop('${a}','30000000-0000-4000-8000-000000000001',1);`);assert.equal(stop,'t');
  const stopped=await get(ta);assert.equal(stopped.data.mission.status,'stopped');assert.equal(stopped.data.mission.events.at(-1).kind,'stopped');
 }finally{await new Promise(ok=>server.close(ok))}
});
