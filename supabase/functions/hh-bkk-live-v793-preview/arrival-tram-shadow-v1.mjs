// Temporary passive diagnostic, no DB writes, no sends, no BKK acquisition.
// Uses the same existing authenticated full-vehicle feed, with pinned validated static data.
import {createUniversalArrivalResolver,normalizeUniversalArrivalBatch} from './smart-arrival-universal-resolver-v1.mjs';
const START=Date.parse('2026-12-05T08:42:00Z'),END=Date.parse('2026-12-05T09:45:00Z');
const BASE='https://raw.githubusercontent.com/zsoltandmonika-cloud/berlet-app/30fc7da27a1deaa8b62a33a32ef5b97f6afcc2b6/healthhub/guardian/arrival-candidate-v1/';
const SOURCES=[
 ['tram-17.json',1451360,'ad28db012c22835533638a8a6c360bc0c3b882b732a328fd5fb0951d3d4f3f46'],
 ['tram-19.json',1095884,'156ebeef84befc25408a00ee2564b8edb531b50ee2487f9b7df537a7e2d18c1d']
];
const CATALOG={schemaVersion:1,source:'BKK Zrt., CC BY 4.0',feedType:'GTFS static route catalog (NOT real-time)',generatedAt:'2026-12-04T04:32:59+00:00',routes:[{id:'17',mode:'tram',gtfsRouteIds:['3170']},{id:'19',mode:'tram',gtfsRouteIds:['3190']}]};
const own=(o,k)=>o!=null&&Object.prototype.hasOwnProperty.call(o,k);
let resolver=null,pending=null,retryAfter=0,lastSample=0;
export async function loadTramResolver(now){
 if(now>=Date.parse('2026-12-05T12:00:00Z')||now<START)return null;
 if(resolver)return resolver;
 if(now<retryAfter)return null;
 if(pending)return pending;
 pending=(async()=>{
  try{
   const indexes=await Promise.all(SOURCES.map(async([name,size,hash])=>{
    const r=await fetch(BASE+name,{signal:AbortSignal.timeout(6000),redirect:'error'});
    if(!r.ok||!r.body)throw Error('candidate-http');
    const reader=r.body.getReader(),bytes=new Uint8Array(size);let offset=0;
    try{for(;;){const {done,value}=await reader.read();if(done)break;if(offset+value.length>size)throw Error('candidate-size');bytes.set(value,offset);offset+=value.length}}
    finally{await reader.cancel().catch(()=>{});}
    if(offset!==size)throw Error('candidate-size');
    const digest=[...new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))].map(x=>x.toString(16).padStart(2,'0')).join('');
    if(digest!==hash)throw Error('candidate-integrity');
    return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));
   }));
   resolver=createUniversalArrivalResolver({catalog:CATALOG,indexes,now});
   if(!resolver)throw Error('candidate-schema');
   return resolver;
  }catch(_){retryAfter=Date.now()+300000;return null}
 })();
 try{return await pending}finally{pending=null}
}
export function summarizeTramShadow(feed,resolve,now){
 const rows=Array.isArray(feed?.entity)?feed.entity:null;
 if(!rows||rows.length>5000||(own(feed.header,'incrementality')&&feed.header.incrementality!==0))return {status:'invalid-feed'};
 const result={status:'ok',lines:{'tram:17':{raw:0,resolved:0,arrived:0,approach:0,inTransit:0,directions:[0,0],targetArrived:0},'tram:19':{raw:0,resolved:0,arrived:0,approach:0,inTransit:0,directions:[0,0],targetArrived:0}}};
 for(const e of rows){const key=e?.vehicle?.trip?.routeId==='3170'?'tram:17':e?.vehicle?.trip?.routeId==='3190'?'tram:19':null;if(key)result.lines[key].raw++}
 const batch=normalizeUniversalArrivalBatch(feed,resolve,now);
 if(!batch){result.status='invalid-or-stale-feed';return result}
 for(const v of batch.observations){
  const line=result.lines[v.routeKey];if(!line)continue;
  line.resolved++;line.directions[v.directionId]++;
  if(v.status==='STOPPED_AT'){line.arrived++;if(v.stopId==='F00590'&&v.directionId===(v.routeKey==='tram:17'?1:0))line.targetArrived++}
  else if(v.status==='INCOMING_AT')line.approach++;
  else if(v.status==='IN_TRANSIT_TO')line.inTransit++;
 }
 return result;
}
// Only called for existing fresh upstream responses. No extra BKK request.
// One concurrent task per isolate; hard auto-stop, no client-controlled window.
let busy=false;
export function observeTramShadow(feed,now){
 if(now<START||now>=END||busy||now-lastSample<15000)return null;
 busy=true;lastSample=now;
 return (async()=>{
  try{
   const r=await loadTramResolver(now);
   const report=r?summarizeTramShadow(feed,r,now):{status:'static-unavailable'};
   if(Date.now()<END)console.info('HH_ARRIVAL_TRAM_SHADOW_V1',JSON.stringify(report));
  }catch(_){/* Diagnostics never change normal response or deliver anything. */}
  finally{busy=false}
 })();
}
