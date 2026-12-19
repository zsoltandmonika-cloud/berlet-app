// Read-only cloud API candidate. NOT a public route until a reviewed identity
// adapter and private database connection are installed. Never trust headers,
// query parameters or body fields as owner identity.
const uuid=x=>typeof x==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(x);
export const dashboardSQL=`
select jsonb_build_object(
 'missionId',m.id,'name',m.scope->>'name','project',p.name,
 'engine',m.scope->>'engine','status',m.state,'approved',m.approved_at is not null,
 'observedAt',floor(extract(epoch from statement_timestamp())*1000)::bigint,
 'createdAt',floor(extract(epoch from m.created_at)*1000)::bigint,
 'stoppedAt',(select floor(extract(epoch from e.at)*1000)::bigint from sho_mc_private.events e
  where e.owner_id=m.owner_id and e.mission_id=m.id and e.kind='stopped' order by e.version desc limit 1),
 'milestones',case when jsonb_typeof(m.scope->'milestones')='array' then m.scope->'milestones' else '[]'::jsonb end,
 'events',coalesce((select jsonb_agg(jsonb_build_object('kind',e.kind,'at',floor(extract(epoch from e.at)*1000)::bigint) order by e.version)
  from sho_mc_private.events e where e.owner_id=m.owner_id and e.mission_id=m.id),'[]'::jsonb)
) as dashboard
from sho_mc_private.missions m join sho_mc_private.projects p on p.owner_id=m.owner_id and p.id=m.project_id
where m.owner_id=$1::uuid
order by (m.state='queued') desc,m.created_at desc,m.id desc limit 1`;
const finiteTime=x=>Number.isSafeInteger(x)&&x>=0;
export function planningSnapshot(row){
 if(row==null)return {mode:'planning-only',executionEnabled:false,mission:null};
 if(!uuid(row.missionId)||typeof row.name!=='string'||!row.name.trim()||typeof row.project!=='string'||!['chatgpt','codex','hybrid'].includes(row.engine)||!['queued','stopped'].includes(row.status)||typeof row.approved!=='boolean'||!finiteTime(row.createdAt)||!finiteTime(row.observedAt)||row.observedAt<row.createdAt||!Array.isArray(row.milestones)||row.milestones.length<1||row.milestones.length>24||!Array.isArray(row.events)||row.events.length>2)throw Error('INVALID_PERSISTED_STATE');
 const end=row.status==='stopped'?row.stoppedAt:row.observedAt;
 if(!finiteTime(end)||end<row.createdAt||end>row.observedAt||(row.status==='queued'&&row.stoppedAt!==null))throw Error('INVALID_PERSISTED_TIME');
 const milestones=row.milestones.map(m=>{if(typeof m?.name!=='string'||!m.name.trim()||m.name.length>160)throw Error('INVALID_MILESTONE');return {name:m.name,status:'pending'}});
 let prior=row.createdAt;const seen=new Set();
 const events=row.events.map(e=>{if(!['approved','stopped'].includes(e?.kind)||seen.has(e.kind)||!finiteTime(e.at)||e.at<prior||e.at>end)throw Error('INVALID_EVENT');prior=e.at;seen.add(e.kind);return {kind:e.kind,at:e.at}});
 if(seen.has('approved')!==row.approved||seen.has('stopped')!==(row.status==='stopped')||(row.status==='stopped'&&events.at(-1)?.at!==row.stoppedAt))throw Error('INVALID_EVENT_STATE');
 return {mode:'planning-only',executionEnabled:false,mission:{id:row.missionId,name:row.name,project:row.project,engine:row.engine,status:row.status,approved:row.approved,observedAt:row.observedAt,elapsedMs:end-row.createdAt,waitingMs:end-row.createdAt,activeMs:0,progressPercent:0,milestones,events}};
}
// query(text, values) is a private parameterized database adapter.
// authenticate(request) must validate an actual session and membership server-side.
export function createDashboardHandler({query,authenticate}={}){
 if(typeof query!=='function'||typeof authenticate!=='function')throw Error('TRUSTED_ADAPTERS_REQUIRED');
 const json=(status,data)=>({status,headers:{'content-type':'application/json; charset=utf-8','cache-control':'private, no-store','x-content-type-options':'nosniff','vary':'Cookie, Authorization'},body:JSON.stringify(data)});
 return async request=>{
  if(request.method!=='GET')return json(405,{error:'METHOD_NOT_ALLOWED'});
  if(request.path!=='/api/mission-control/dashboard')return json(404,{error:'NOT_FOUND'});
  try{
   const identity=await authenticate(request);
   if(identity?.verified!==true||!uuid(identity.ownerId))return json(401,{error:'UNAUTHORIZED'});
   const result=await query(dashboardSQL,[identity.ownerId]);
   if(!Array.isArray(result?.rows)||result.rows.length>1)throw Error('INVALID_DATABASE_RESPONSE');
   return json(200,planningSnapshot(result.rows[0]?.dashboard??null));
  }catch{return json(503,{error:'DASHBOARD_UNAVAILABLE'})}
 };
}
