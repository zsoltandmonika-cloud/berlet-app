// Trusted worker adapters. No browser bearer token is stored; no public endpoint.
import {createConnectionBroker} from './connection-broker.mjs';
import {accountKey} from '../account-model.mjs';
const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const validId=s=>typeof s==='string'&&/^[A-Za-z0-9_+=-]{1,512}$/.test(s);
const allowedProfile=p=>['z','m'].includes(p);
const allowedProvider=p=>['gmail','outlook','m365'].includes(p);
const bindingOK=b=>b&&allowedProfile(b.profile)&&allowedProvider(b.provider)&&['ownerId','sessionId','connectionId','deviceId'].every(k=>uuid.test(b[k]??''));
export function projectDepartureEvent(provider,row,eventId){
 if(!allowedProvider(provider)||!row||row.id!==eventId)return {complete:false};
 const google=provider==='gmail';
 if(google?row.status==='cancelled':row.isCancelled===true)return {complete:true,id:eventId,cancelled:true};
 const privateEvent=google?['private','confidential'].includes(row.visibility):['private','confidential'].includes(row.sensitivity);
 if(privateEvent)return {complete:true,id:eventId,cancelled:false,private:true};
 const raw=google?row.start?.dateTime:row.start?.timeZone==='UTC'&&typeof row.start.dateTime==='string'?row.start.dateTime.replace(/Z$/,'')+'Z':null;
 const start=typeof raw==='string'&&/(Z|[+-]\d{2}:\d{2})$/i.test(raw)?Date.parse(raw):NaN;
 const loc=google?row.location:row.location?.displayName;
 if(!Number.isFinite(start)||typeof loc!=='string'||!loc.trim()||loc.length>240)return {complete:true,id:eventId,cancelled:false,private:false,start:null,location:null};
 if(google?row.status!=='confirmed':row.isCancelled!==false||row.isAllDay!==false)return {complete:false};
 return {complete:true,id:eventId,cancelled:false,private:false,start,location:loc.replace(/[\x00-\x1f\x7f]/g,' ')};
}
export function createDepartureEventReader({authorizeGrant,fetcher=globalThis.fetch,clock=Date.now}){
 if(typeof authorizeGrant!=='function'||typeof fetcher!=='function')throw Error('invalid_departure_reader');
 return async function readEvent(binding,{signal}={}){
  if(!bindingOK(binding)||!validId(binding.eventId)||signal?.aborted)return {complete:false};
  const grant=await authorizeGrant(binding);
  if(grant?.accountKey!==accountKey(binding.profile,binding.provider,binding.connectionId)||typeof grant.accessToken!=='string'||!grant.accessToken||/[\r\n]/.test(grant.accessToken)||!Number.isFinite(grant.expiresAt)||grant.expiresAt<=clock()+30000||signal?.aborted)return {complete:false};
  const google=binding.provider==='gmail';
  const base=(google?'https://www.googleapis.com/calendar/v3/calendars/primary/events/':'https://graph.microsoft.com/v1.0/me/calendar/events/')+encodeURIComponent(binding.eventId);
  const u=new URL(base);
  if(google)u.searchParams.set('fields','id,status,start,location,visibility');
  else u.searchParams.set('$select','id,start,location,isAllDay,isCancelled,sensitivity');
  const r=await fetcher(u.href,{method:'GET',headers:{Authorization:'Bearer '+grant.accessToken,Accept:'application/json',...(google?{}:{Prefer:'outlook.timezone="UTC", IdType="ImmutableId"'})},credentials:'omit',cache:'no-store',redirect:'error',signal});
  if(r.status===404||r.status===410)return {complete:true,id:binding.eventId,cancelled:true};
  if(!r.ok||signal?.aborted)return {complete:false};
  return projectDepartureEvent(binding.provider,await r.json(),binding.eventId);
 };
}
export function createDepartureBackgroundAdapters({pool,repository,envelope,tokenClient,fetcher=globalThis.fetch,clock=Date.now}){
 if(typeof pool?.query!=='function'||typeof repository?.listConnections!=='function')throw Error('invalid_departure_authority');
 async function authorize(binding,{signal}={}){
  if(!bindingOK(binding)||signal?.aborted)return false;
  const r=await pool.query('SELECT sho_connect_one_private.resolve_mail_push_device($1::uuid,$2::uuid,$3,NULL,$4::uuid) AS id',[binding.ownerId,binding.sessionId,binding.profile,binding.deviceId]);
  if(r.rows[0]?.id!==binding.deviceId||signal?.aborted)return false;
  const rows=await repository.listConnections({ownerId:binding.ownerId,profile:binding.profile});
  return !signal?.aborted&&rows.some(x=>x.connectionId===binding.connectionId&&x.provider===binding.provider&&x.status==='active');
 }
 const trusted=new WeakSet();
 const broker=createConnectionBroker({repository,envelope,tokenClient,now:clock,authorizeProfile:async(session,profile)=>{
  if(!trusted.has(session)||session.binding.profile!==profile||!await authorize(session.binding))return null;
  return {id:session.binding.ownerId,sessionId:session.binding.sessionId};
 }});
 const readEvent=createDepartureEventReader({fetcher,clock,authorizeGrant:async binding=>{
  const session={binding};trusted.add(session);
  try{return await broker.grant({session,profile:binding.profile,provider:binding.provider,connectionId:binding.connectionId})}finally{trusted.delete(session)}
 }});
 return {authorize,readEvent};
}
const point=p=>p&&Number.isFinite(p.lat)&&Number.isFinite(p.lng)&&p.lat>=46&&p.lat<=49&&p.lng>=17&&p.lng<=21;
export function createDepartureRoadEstimator({apiKey,fetcher=globalThis.fetch,enabled=false}){
 // Only the budget-reserving worker can call this adapter. Dedicated server key;
 // no browser JWT, and no retry or OSRM masquerading as current traffic.
 return async function estimateRoad({origin,destination,signal}){
  if(!enabled||typeof apiKey!=='string'||apiKey.length<24||!point(origin)||!point(destination)||signal?.aborted)throw Error('departure_traffic_disabled');
  const loc=p=>({location:{latLng:{latitude:p.lat,longitude:p.lng}}});
  const r=await fetcher('https://routes.googleapis.com/directions/v2:computeRoutes',{method:'POST',headers:{'Content-Type':'application/json','X-Goog-Api-Key':apiKey,'X-Goog-FieldMask':'routes.duration'},body:JSON.stringify({origin:loc(origin),destination:loc(destination),travelMode:'DRIVE',routingPreference:'TRAFFIC_AWARE'}),credentials:'omit',cache:'no-store',redirect:'error',signal:signal?AbortSignal.any([signal,AbortSignal.timeout(10000)]):AbortSignal.timeout(10000)});
  if(!r.ok)throw Error('departure_traffic_unavailable');
  const data=await r.json(),raw=data?.routes?.[0]?.duration;
  if(typeof raw!=='string'||!/^\d+(?:\.\d+)?s$/.test(raw))throw Error('departure_traffic_unavailable');
  const travelMinutes=Math.ceil(Number(raw.slice(0,-1))/60);
  if(!Number.isInteger(travelMinutes)||travelMinutes<1||travelMinutes>300)throw Error('departure_traffic_unavailable');
  return {source:'Google Routes',trafficAware:true,travelMinutes};
 };
}
