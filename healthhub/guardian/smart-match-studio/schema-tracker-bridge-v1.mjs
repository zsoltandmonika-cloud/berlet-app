/* Read-only compatibility bridge for the existing one-vehicle tracker.
 * No storage writes, no automatic activation, no GPS or legacy migration.
 * The Studio library remains the sole source of truth for Studio routes. */
import {SCHEMA,profileCanUse} from "./schema-core-v1.mjs";
import {readLibrary,visibleSchemas} from "./schema-library-v1.mjs";
const validId=id=>typeof id==="string"&&/^studio-[a-zA-Z0-9-]{1,83}$/.test(id);
const modes=new Set(["bus","tram","metro","trolley","hev","rail","other"]);
export function studioTemplate(schema,profile){
 if(!profileCanUse(schema,profile)||!validId(schema.id)||!Array.isArray(schema.legs)||!schema.legs.length)return null;
 if(!schema.legs.every(l=>l&&modes.has(l.mode)&&typeof l.routeId==="string"&&l.routeId&&typeof l.line==="string"&&l.line&&typeof l.direction==="string"&&typeof l.from?.id==="string"&&typeof l.to?.id==="string"&&typeof l.from?.name==="string"&&typeof l.to?.name==="string"))return null;
 const first=schema.legs[0],last=schema.legs.at(-1),routeKey=l=>l.mode==="bus"&&l.line==="260"?"260":l.mode+":"+l.line;
 return {schema:"sh9.smart-match.template/1",id:schema.id,profile,reverseId:schema.reverseId,title:schema.title,
  originLabel:schema.origin,destinationLabel:schema.destination,type:"transfer",favoriteRoute:false,multiLegDraft:true,
  originStop:first.from.name,transferStop:first.to.name,targetStop:last.from.name,targetAfterStop:last.to.name,
  targetRoute:routeKey(last),targetRoutes:[routeKey(last)],targetHeadsign:last.headsign||"",feederRoutes:schema.legs.slice(0,-1).map(routeKey),
  startHour:0,endHour:24,originWalkMin:10,originSafetyMin:0,transferWalkMin:0,maxWaitMin:5,transferSafetyMin:0,maxTransferMeters:350,
  destinationWalkMin:0,studioSchema:schema,flowSteps:[{role:"origin",label:schema.origin,detail:first.from.name},...schema.legs.map(l=>({role:l.mode,label:l.line,detail:l.from.name+" → "+l.to.name})),{role:"destination",label:schema.destination,detail:last.to.name}]};
}
export function studioTemplates(storage,profile){
 try{return visibleSchemas(readLibrary(storage),profile).map(s=>studioTemplate(s,profile)).filter(Boolean)}catch(_){return []}
}
export function readStudioTemplate(storage,profile,id){
 if(!validId(id))return null;
 return studioTemplates(storage,profile).find(t=>t.id===id)||null;
}
export function studioRoute(item){
 const s=item?.studioSchema;
 if(!s||s.schema!==SCHEMA||item.id!==s.id||!studioTemplate(s,item.profile))return null;
 return {profile:item.profile,legs:s.legs.map(l=>({...l,mode:l.mode,lines:[l.line],feed:"studio",from:l.from.name,to:l.to.name,exactLeg:l})),
  revision:JSON.stringify(s.legs.map(l=>[l.routeId,l.mode,l.line,l.direction,l.from.id,l.to.id]))};
}
export function isStudioId(id){return validId(id)}
// Generic current-stage logic: no fixed three-leg limit. Edits invalidate
// the previous route revision; the existing Golden Standard session is not read.
export const STUDIO_SESSION_KEY="sho-smart-match-studio-session-v1:";
export function studioProgress(item,record,now=Date.now()){
 const route=studioRoute(item);if(!route)return null;
 const fresh={routeId:item.id,revision:route.revision,stage:0,boarded:null,at:now};
 if(!record||record.routeId!==item.id||record.revision!==route.revision||!Number.isInteger(record.stage)||record.stage<0||record.stage>route.legs.length||!Number.isSafeInteger(record.at)||record.at>now||now-record.at>=14400000)return fresh;
 if(record.boarded){
  const leg=route.legs[record.stage-1],b=record.boarded;
  if(!leg||b.mode!==leg.mode||b.line!==leg.line||!Number.isSafeInteger(b.ms)||Math.abs(b.ms-record.at)>=14400000)return fresh;
 }
 return {...fresh,stage:record.stage,boarded:record.boarded?{mode:record.boarded.mode,line:record.boarded.line,ms:record.boarded.ms}:null,at:record.at};
}
export function studioCurrentLeg(item,record){return studioRoute(item)?.legs[record?.stage]||null}
export function advanceStudio(item,record,vehicle,now=Date.now()){
 const p=studioProgress(item,record,now);if(!p)return null;
 if(p.boarded)return {...p,boarded:null,at:now};
 const leg=studioCurrentLeg(item,p);
 if(!leg||!vehicle||leg.mode!==vehicle.mode||leg.line!==vehicle.line||!Number.isSafeInteger(vehicle.ms)||Math.abs(vehicle.ms-now)>=14400000)return null;
 return {...p,stage:p.stage+1,boarded:{mode:vehicle.mode,line:vehicle.line,ms:vehicle.ms},at:now};
}
export function studioCompleted(item,record){const route=studioRoute(item);return !!route&&record?.routeId===item.id&&record.revision===route.revision&&record.stage===route.legs.length&&!record.boarded}
