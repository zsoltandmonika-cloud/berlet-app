/* Smart Match Studio v1: time-independent, source-bound route schema.
 * Isolated from the approved runtime. No storage, GPS, network, DOM or mutation.
 * Planner plans, Studio validates, tracker follows one current leg. */
export const SCHEMA="sho.smart-match.schema/1",SOURCE="BKK Zrt., CC BY 4.0";
const MODES=new Set(["bus","tram","metro","trolley","hev","rail","other"]);
const str=(v,max=120)=>typeof v==="string"&&v.trim()&&v.length<=max;
const norm=v=>String(v||"").normalize("NFC").trim().toLocaleLowerCase("hu-HU");
const fresh=(s,now)=>Number.isFinite(Date.parse(s))&&Date.parse(s)<=now+60000&&now-Date.parse(s)<36*3600000;
const point=s=>({id:s[0],name:s[1],lat:s[2],lng:s[3]});
function validPoint(p){return p&&str(p.id)&&str(p.name)&&Number.isFinite(p.lat)&&Number.isFinite(p.lng)&&Math.abs(p.lat)<=90&&Math.abs(p.lng)<=180}
function key(l){return JSON.stringify([l.routeId,l.mode,l.line,l.direction,l.from.id,l.to.id])}
export function networkIndex(network,now=Date.now()){
 if(network?.schemaVersion!==1||network.source!==SOURCE||!fresh(network.generatedAt,now)||!Array.isArray(network.routes))throw Error("studio_network_invalid");
 const routes=[];
 for(const r of network.routes){
  if(!str(r.gtfsRouteId,100)||!str(r.id,16)||!MODES.has(r.mode)||!str(r.direction,16)||!Array.isArray(r.stops)||r.stops.length<2)continue;
  const stops=r.stops.map(point);
  if(!stops.every(validPoint))continue;
  routes.push({routeId:r.gtfsRouteId,line:r.id,mode:r.mode,direction:r.direction,headsign:String(r.headsign||""),stops});
 }
 if(!routes.length)throw Error("studio_network_empty");
 return {generatedAt:network.generatedAt,routes};
}
function matchStop(s,selector){
 if(typeof selector==="string")return norm(s.name)===norm(selector);
 return !!selector&&(selector.id?s.id===selector.id:norm(s.name)===norm(selector.name));
}
// A requested line is optional. Exact GTFS route and stop IDs, not names alone,
// distinguish branches and directions. A caller must approve ambiguous choices.
export function legChoices(index,from,to,preferred={}){
 const unique=new Map();
 for(const r of index.routes){
  if(preferred.routeId&&preferred.routeId!==r.routeId||preferred.line&&preferred.line!==r.line||preferred.mode&&preferred.mode!==r.mode||preferred.direction&&preferred.direction!==r.direction)continue;
  for(let i=0;i<r.stops.length-1;i++){
   if(!matchStop(r.stops[i],from))continue;
   for(let j=i+1;j<r.stops.length;j++){
    if(!matchStop(r.stops[j],to)||r.stops[i].id===r.stops[j].id)continue;
    const leg={routeId:r.routeId,line:r.line,mode:r.mode,direction:r.direction,headsign:r.headsign,from:r.stops[i],to:r.stops[j],stopCount:j-i};
    const k=key(leg),prior=unique.get(k);
    if(!prior||leg.stopCount<prior.stopCount)unique.set(k,leg);
   }
  }
 }
 return [...unique.values()].sort((a,b)=>a.stopCount-b.stopCount||a.line.localeCompare(b.line,"hu",{numeric:true})||key(a).localeCompare(key(b)));
}
export function resolveWaypoints(index,waypoints,preferences=[]){
 if(!Array.isArray(waypoints)||waypoints.length<2)throw Error("studio_waypoints_required");
 return waypoints.slice(1).map((to,i)=>({from:waypoints[i],to,choices:legChoices(index,waypoints[i],to,preferences[i]||{})}));
}
function exactLeg(index,input){
 if(!input||!str(input.routeId)||!str(input.line)||!MODES.has(input.mode)||!str(input.direction)||!input.from?.id||!input.to?.id)throw Error("studio_leg_invalid");
 const choices=legChoices(index,{id:input.from.id},{id:input.to.id},{routeId:input.routeId,line:input.line,mode:input.mode,direction:input.direction});
 if(choices.length!==1)throw Error("studio_direction_unverified");
 return choices[0];
}
function label(value){if(!str(value,85))throw Error("studio_label_required");return value.trim()}
function gap(a,b){
 const rad=Math.PI/180,dy=(a.lat-b.lat)*rad,dx=(a.lng-b.lng)*rad*Math.cos((a.lat+b.lat)/2*rad);
 return Math.round(6371000*Math.hypot(dx,dy));
}
// No date, clock, vehicle ID, delay, live ETA, profile state or private place
// coordinates survive import. Only public stop data and user-chosen labels.
export function buildSchema(index,{id,title,origin,destination,legs,reverseId=null,owner,shared=false}){
 if(!str(id,90)||!/^studio-[a-zA-Z0-9-]+$/.test(id)||!["monika","zsolt"].includes(owner)||typeof shared!=="boolean"||!Array.isArray(legs)||!legs.length||reverseId!==null&&(!str(reverseId,90)||!/^studio-[a-zA-Z0-9-]+$/.test(reverseId)||reverseId===id))throw Error("studio_schema_invalid");
 const checked=legs.map(l=>exactLeg(index,l));
 const transitions=checked.slice(1).map((l,i)=>({fromStopId:checked[i].to.id,toStopId:l.from.id,approxMeters:gap(checked[i].to,l.from),kind:"walk-estimate"}));
 return {schema:SCHEMA,id,title:label(title),origin:label(origin),destination:label(destination),owner,shared,reverseId,legs:checked,transitions};
}
// Consume the real Smart Trip planner candidate shape (line/enter/exit).
// Existing matched clocks are deliberately ignored, and topology is rechecked.
export function importPlanner(index,plan,meta){
 if(!Array.isArray(plan?.legs)||!plan.legs.length)throw Error("studio_plan_missing");
 const legs=plan.legs.map(l=>{
  const line=l.line||{},from=l.enter,to=l.exit;
  if(!str(line.gtfsRouteId)||!str(line.id)||!MODES.has(line.mode)||!str(from?.id)||!str(to?.id))throw Error("studio_plan_exact_ids_required");
  const candidates=legChoices(index,{id:from.id},{id:to.id},{routeId:line.gtfsRouteId,line:line.id,mode:line.mode,direction:line.direction});
  if(candidates.length!==1)throw Error("studio_plan_direction_ambiguous");
  return candidates[0];
 });
 return buildSchema(index,{...meta,legs});
}
// Reverse each segment separately against actual topology; never reverse stop
// IDs blindly (opposite platforms often differ). Missing/ambiguous options
// are returned for approval instead of silently constructing a false route.
export function reverseChoices(index,schema){
 return [...schema.legs].reverse().map(l=>({from:l.to.name,to:l.from.name,choices:legChoices(index,l.to.name,l.from.name,{line:l.line,mode:l.mode})}));
}
export function validateService(schema,manifest,trips,day){
 if(!schema||schema.schema!==SCHEMA||!Array.isArray(schema.legs)||!schema.legs.length||manifest?.source!==SOURCE||!manifest.days?.includes(day)||!Array.isArray(trips))throw Error("studio_service_invalid");
 return schema.legs.map(leg=>{
  const meta=manifest.routes?.[leg.routeId];
  if(meta?.shortName!==leg.line||meta.mode!==leg.mode||!meta.shards?.[day])return {routeId:leg.routeId,line:leg.line,available:false,count:0};
  let count=0;
  for(const trip of trips){
   if(trip.routeId!==leg.routeId||trip.line!==leg.line||trip.mode!==leg.mode||!Array.isArray(trip.stops))continue;
   const i=trip.stops.findIndex(s=>s[0]===leg.from.id&&s[3]!==1);
   if(i>=0&&trip.stops.slice(i+1).some(s=>s[0]===leg.to.id&&s[4]!==1&&s[1]>trip.stops[i][2]))count++;
  }
  return {routeId:leg.routeId,line:leg.line,available:count>0,count};
 });
}
export function profileCanUse(schema,profile){
 return schema?.schema===SCHEMA&&["monika","zsolt"].includes(profile)&&(schema.owner===profile||schema.shared===true);
}
