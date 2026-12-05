/* BKK GTFS v1172 · lazy, route-ID-safe schedule shard loader.
 * Downloads only route/service-day shards needed by the displayed candidates.
 * Published planned times are not live vehicle positions or delay predictions.
 */
(function(root,factory){
 const api=factory(root);
 if(typeof module==='object'&&module.exports)module.exports=api;
 if(root)root.HH_BKK_TIMETABLE_SHARDS_V1172=Object.freeze(api);
})(typeof window!=='undefined'?window:null,function(w){
 'use strict';
 const SOURCE='BKK Zrt., CC BY 4.0';
 const FEED='BKK GTFS route/day manifest - planned departures, NOT realtime';
 const SHARD_FEED='BKK GTFS route/day shard - planned departures, NOT realtime';
 const MAX_AGE=36*3600000,MAX_SHARD_BYTES=8*1024*1024,MAX_ROUTES=8000;
 const MODES=new Set(['tram','metro','rail','bus','trolley','hev','other']);
 const cache=new Map(),pending=new Map();
 let activeBaseUrl='';
 const fallbackBase='https://raw.githubusercontent.com/zsoltandmonika-cloud/berlet-app/main/healthhub/guardian/bkk-timetable-v1172/';
 function stampOk(value,now=Date.now()){
  const stamp=Date.parse(value||'');
  return Number.isFinite(stamp)&&stamp<=now+60000&&now-stamp<=MAX_AGE;
 }
 function dateInBudapest(timestamp){
  try{
   const parts=new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Budapest',
    year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date(timestamp));
   const part=key=>parts.find(x=>x.type===key)?.value||'';
   return part('year')+'-'+part('month')+'-'+part('day');
  }catch(_){return ''}
 }
 function validDay(value){
  return typeof value==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(value)&&
   Number.isFinite(Date.parse(value+'T00:00:00Z'));
 }
 function validateManifest(doc,now=Date.now()){
  if(!doc||doc.schemaVersion!==1||doc.source!==SOURCE||doc.feedType!==FEED||
   !stampOk(doc.generatedAt,now)||doc.timezone!=='Europe/Budapest'||
   !Array.isArray(doc.days)||doc.days.length<3||doc.days.length>7||
   !doc.days.every(validDay)||new Set(doc.days).size!==doc.days.length||
   !doc.routes||Array.isArray(doc.routes)||typeof doc.routes!=='object')return null;
  const ids=Object.keys(doc.routes);
  if(ids.length<100||ids.length>MAX_ROUTES||doc.routeCount!==ids.length||
   !Number.isInteger(doc.tripCount)||doc.tripCount<1000||
   !Number.isInteger(doc.stopTimeRows)||doc.stopTimeRows<10000||
   !Number.isInteger(doc.bytes)||doc.bytes<1||doc.bytes>140*1024*1024)return null;
  const routes={};
  for(const id of ids){
   const meta=doc.routes[id];
   if(!id||id.length>100||!meta||typeof meta.shortName!=='string'||
    !meta.shortName||meta.shortName.length>16||!MODES.has(meta.mode)||
    !meta.shards||typeof meta.shards!=='object'||Array.isArray(meta.shards))return null;
   const shards={};
   for(const [day,item] of Object.entries(meta.shards)){
    if(!doc.days.includes(day)||!item||typeof item.path!=='string'||
     !new RegExp('^days/'+day+'/r-[a-f0-9]{64}\\.json$').test(item.path)||
     typeof item.sha256!=='string'||!/^[a-f0-9]{64}$/.test(item.sha256)||
     !Number.isInteger(item.bytes)||item.bytes<1||item.bytes>MAX_SHARD_BYTES||
     !Number.isInteger(item.tripCount)||item.tripCount<1||
     !Number.isInteger(item.stopTimeRows)||item.stopTimeRows<2)return null;
    shards[day]={path:item.path,sha256:item.sha256,bytes:item.bytes,
     tripCount:item.tripCount,stopTimeRows:item.stopTimeRows};
   }
   routes[id]={shortName:meta.shortName,mode:meta.mode,shards};
  }
  return {...doc,routes};
 }
 function validateShard(doc,routeId,serviceDate,meta){
  if(!doc||doc.schemaVersion!==1||doc.source!==SOURCE||
   doc.feedType!==SHARD_FEED||doc.routeId!==routeId||
   doc.serviceDate!==serviceDate||doc.shortName!==meta.shortName||
   doc.mode!==meta.mode||!Array.isArray(doc.trips)||
   doc.trips.length<1||doc.trips.length>100000)return null;
  const trips=[];
  for(const row of doc.trips){
   if(!Array.isArray(row)||row.length!==2||typeof row[0]!=='string'||
    !row[0]||row[0].length>120||!Array.isArray(row[1])||
    row[1].length<2||row[1].length>500)continue;
   let previous=-Infinity,stops=[],valid=true;
   for(const stop of row[1]){
    if(!Array.isArray(stop)||![3,5].includes(stop.length)||typeof stop[0]!=='string'||
     !stop[0]||stop[0].length>120||!Number.isInteger(stop[1])||
     !Number.isInteger(stop[2])||stop[1]>stop[2]||stop[1]<previous||
     (stop.length===5&&(!Number.isInteger(stop[3])||stop[3]<0||stop[3]>4||
      !Number.isInteger(stop[4])||stop[4]<0||stop[4]>4))){
     valid=false;break;
    }
    previous=stop[2];stops.push(stop);
   }
   if(valid&&stops.length>1)trips.push({
    routeId,line:meta.shortName,mode:meta.mode,tripId:row[0],stops
   });
  }
  return trips.length?trips:null;
 }
 function resolveRouteIds(plans,manifest){
  const found=new Set();
  for(const plan of Array.isArray(plans)?plans:[]){
   for(const leg of Array.isArray(plan?.legs)?plan.legs:[]){
    const line=leg?.line;if(!line)continue;
    const exact=String(line.gtfsRouteId||'');
    if(exact&&manifest.routes[exact]&&
     manifest.routes[exact].shortName===String(line.id||'')&&
     manifest.routes[exact].mode===String(line.mode||'')){
     found.add(exact);continue;
    }
    const short=String(line.id||''),mode=String(line.mode||'');
    const matches=Object.entries(manifest.routes).filter(([,meta])=>
     meta.shortName===short&&(!mode||meta.mode===mode));
    // Legacy graph rows without GTFS route_id are only safe when unambiguous.
    if(matches.length===1)found.add(matches[0][0]);
   }
  }
  return [...found].sort();
 }
 function serviceDates(query={},now=Date.now(),manifestDays=[]){
  const mode=['now','depart','arrive'].includes(query?.mode)?query.mode:'now';
  const at=mode==='now'?now:Number(query?.at);
  if(!Number.isFinite(at))return [];
  const start=mode==='arrive'?at-4*3600000:mode==='depart'?at:now;
  const end=mode==='arrive'?at:mode==='depart'?at+90*60000:now+90*60000;
  const from=dateInBudapest(start-24*3600000),to=dateInBudapest(end+24*3600000);
  if(!from||!to)return [];
  return manifestDays.filter(day=>day>=from&&day<=to);
 }
 function requestKey(plans,query,manifest,now=Date.now()){
  if(!manifest)return '';
  const ids=resolveRouteIds(plans,manifest);
  const days=serviceDates(query,now,manifest.days);
  return ids.length&&days.length?ids.join(',')+'|'+days.join(','):'';
 }
 async function digestHex(text){
  try{
   const cryptoApi=w?.crypto||globalThis.crypto;
   if(!cryptoApi?.subtle||typeof TextEncoder==='undefined')return null;
   const digest=await cryptoApi.subtle.digest('SHA-256',new TextEncoder().encode(text));
   return [...new Uint8Array(digest)].map(x=>x.toString(16).padStart(2,'0')).join('');
  }catch(_){return null}
 }
 async function loadManifest(options={}){
  const fetcher=options.fetcher||w?.fetch?.bind(w)||globalThis.fetch;
  if(typeof fetcher!=='function')return null;
  const localBase=options.baseUrl?
   new URL(options.baseUrl,w?.location?.href||fallbackBase).href:
   (w?.location?.href?new URL('./bkk-timetable-v1172/',w.location.href).href:'');
  const bases=[localBase,fallbackBase].filter((x,i,a)=>x&&a.indexOf(x)===i);
  for(const base of bases){
   try{
    const response=await fetcher(new URL('manifest.json',base).href,{cache:'no-store'});
    if(!response.ok)continue;
    const checked=validateManifest(await response.json());
    if(checked){activeBaseUrl=base;return checked}
   }catch(_){}
  }
  return null;
 }
 async function fetchShard(routeId,day,routeMeta,manifest,baseUrl,fetcher){
  const item=routeMeta.shards[day];if(!item)return {trips:[],failed:false};
  const key=item.path+':'+item.sha256;
  if(cache.has(key))return {trips:cache.get(key)||[],failed:cache.get(key)===null};
  if(pending.has(key))return pending.get(key);
  const task=(async()=>{
   try{
    const url=new URL(item.path,baseUrl).href+'?v='+encodeURIComponent(item.sha256);
    const response=await fetcher(url,{cache:'force-cache'});
    if(!response.ok)throw Error('HTTP '+response.status);
    const text=await response.text();
    const bytes=new TextEncoder().encode(text).length;
    if(bytes!==item.bytes||bytes>MAX_SHARD_BYTES)throw Error('Shard size mismatch');
    const digest=await digestHex(text);
    if(!digest||digest!==item.sha256)throw Error('Shard checksum unavailable or mismatched');
    const doc=JSON.parse(text),trips=validateShard(doc,routeId,day,routeMeta);
    if(!trips||trips.length!==item.tripCount)throw Error('Shard validation failed');
    const rows=trips.reduce((sum,t)=>sum+t.stops.length,0);
    if(rows!==item.stopTimeRows)throw Error('Shard stop-time count mismatch');
    cache.set(key,trips);
    return {trips,failed:false};
   }catch(_){return {trips:[],failed:true}}
   finally{pending.delete(key)}
  })();
  pending.set(key,task);return task;
 }
 async function mapLimit(items,limit,fn){
  const out=new Array(items.length);let next=0;
  async function worker(){
   while(true){const index=next++;if(index>=items.length)return;out[index]=await fn(items[index],index)}
  }
  await Promise.all(Array.from({length:Math.min(limit,items.length)},worker));
  return out;
 }
 async function loadForPlans(plans,query={},options={}){
  const manifest=validateManifest(options.manifest||null,options.now??Date.now());
  const now=options.now??Date.now();
  if(!manifest)return {generatedAt:'',trips:[],_index:new Map(),failedCount:0,requestedCount:0,routeIds:[],days:[]};
  const routeIds=resolveRouteIds(plans,manifest);
  const days=serviceDates(query,now,manifest.days);
  const baseUrl=options.baseUrl||activeBaseUrl||fallbackBase;
  const fetcher=options.fetcher||w?.fetch?.bind(w)||globalThis.fetch;
  if(typeof fetcher!=='function')return {generatedAt:manifest.generatedAt,trips:[],_index:new Map(),failedCount:1,requestedCount:0,routeIds,days};
  const requests=[];
  for(const routeId of routeIds){
   const meta=manifest.routes[routeId];
   for(const day of days)if(meta.shards[day])requests.push({routeId,day,meta});
  }
  const results=await mapLimit(requests,8,item=>
   fetchShard(item.routeId,item.day,item.meta,manifest,baseUrl,fetcher));
  const trips=results.flatMap(result=>result?.trips||[]);
  const failedCount=results.filter(result=>result?.failed).length;
  return {generatedAt:manifest.generatedAt,trips,_index:new Map(),
   failedCount,requestedCount:requests.length,routeIds,days};
 }
 function clearCache(){cache.clear();pending.clear()}
 return {validateManifest,validateShard,resolveRouteIds,serviceDates,requestKey,
  loadManifest,loadForPlans,clearCache,version:'1172'};
});
