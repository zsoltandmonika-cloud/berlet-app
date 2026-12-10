import {SAMPLES,HOME,FAMILY_OUTBOUND,FAMILY_RETURN} from "../smart-260-connect/core.mjs?v=20261208-elastic-commute";
import {familyIITemplates} from "./schema-runtime-v1.mjs";
const clone=x=>JSON.parse(JSON.stringify(x));
const MORGAN_OUTBOUND=Object.freeze({
 schema:"sh9.smart-match.template/1",
 id:"zsolt-home-to-morgan-stanley",reverseId:"zsolt-morgan-stanley-to-home",
 profile:"zsolt",type:"transfer",favoriteRoute:false,multiLegDraft:false,
 title:"Zsolt · Otthon → Morgan Stanley",
 originLabel:"Otthon",destinationLabel:"Morgan Stanley · Millennium III",
 originFavoriteSlot:null,destinationFavoriteSlot:null,
 originStop:"Citronella utca",transferStop:"Bécsi út / Vörösvári út",
 targetStop:"Közvágóhíd H",targetRoute:"tram:1",targetRoutes:["tram:1"],
 targetAfterStop:"",destinationTransitStop:"Közvágóhíd H",
 targetHeadsign:"Kelenföld vasútállomás M",feederRoutes:["260"],
 feederHeadsign:"Óbudai rendelőintézet",
 startHour:10,endHour:15,
 originWalkMin:10,originSafetyMin:2,transferWalkMin:3,transferSafetyMin:2,
 maxWaitMin:8,maxTransferMeters:350,destinationWalkMin:5,
 arrivalTargetDate:"2026-11-13",arrivalTargetTime:"13:40",
 // A published 260 timetable indicated 12:22 from Citronella. NOT live-verified.
 recommendedBusDeparture:"12:22",recommendedBusStop:"Citronella utca",
 recommendedBusStatus:"published_timetable_recheck",
 routePriority:"few_transfers_arrive_by",routeSource:"BKK published 260 and tram 1 schedules; user must confirm live timetable",
 walkEstimate:"Közvágóhíd H → Lechner Ödön fasor 8: kb. 4–6 perc gyalog (becslés)",
 optionalLastBusRoutes:[],optionalLastBusStop:null,optionalShortWalkTrams:[],
 flowSteps:[
  {role:"origin",label:"Otthon",detail:"Testvérhegy"},
  {role:"walk",label:"≈ 10p",detail:"Otthon → Citronella utca (becslés)"},
  {role:"bus",label:"260",detail:"Citronella utca → Bécsi út / Vörösvári út · Óbudai rendelőintézet felé"},
  {role:"tram",label:"1",detail:"Bécsi út / Vörösvári út → Közvágóhíd H · Kelenföld felé"},
  {role:"walk",label:"≈ 4–6p",detail:"Közvágóhíd H → Lechner Ödön fasor 8"},
  {role:"destination",label:"Morgan Stanley",detail:"Millennium Tower III · Lechner Ödön fasor 8 · érkezési cél 13:40"}
 ]
});
const MORGAN_RETURN=Object.freeze({
 schema:"sh9.smart-match.template/1",
 id:"zsolt-morgan-stanley-to-home",reverseId:"zsolt-home-to-morgan-stanley",
 profile:"zsolt",type:"transfer",favoriteRoute:false,multiLegDraft:false,
 title:"Zsolt · Morgan Stanley → Otthon",
 originLabel:"Morgan Stanley · Millennium III",destinationLabel:"Otthon",
 originFavoriteSlot:null,destinationFavoriteSlot:null,
 originStop:"Közvágóhíd H",transferStop:"Bécsi út / Vörösvári út",
 targetStop:"Bécsi út / Vörösvári út",targetRoute:"260",targetRoutes:["260"],
 targetAfterStop:"Citronella utca",destinationTransitStop:"Citronella utca",
 targetHeadsign:"Harsánylejtő",feederRoutes:["tram:1"],
 feederHeadsign:"Bécsi út / Vörösvári út",
 startHour:13,endHour:22,
 originWalkMin:5,originSafetyMin:2,transferWalkMin:3,transferSafetyMin:2,
 maxWaitMin:8,maxTransferMeters:350,destinationWalkMin:10,
 routePriority:"few_transfers_return",routeSource:"BKK published tram 1 and 260 routes; exact returns not verified",
 walkEstimate:"Lechner Ödön fasor 8 → Közvágóhíd H: kb. 4–6 perc gyalog (becslés)",
 optionalLastBusRoutes:[],optionalLastBusStop:null,optionalShortWalkTrams:[],
 flowSteps:[
  {role:"origin",label:"Morgan Stanley",detail:"Millennium Tower III · Lechner Ödön fasor 8"},
  {role:"walk",label:"≈ 4–6p",detail:"Lechner Ödön fasor 8 → Közvágóhíd H"},
  {role:"tram",label:"1",detail:"Közvágóhíd H → Bécsi út / Vörösvári út · Óbuda felé"},
  {role:"bus",label:"260",detail:"Bécsi út / Vörösvári út → Citronella utca · Harsánylejtő felé"},
  {role:"walk",label:"≈ 10p",detail:"Citronella utca → Otthon (becslés)"},
  {role:"destination",label:"Otthon",detail:"Testvérhegy"}
 ]
});
const ZS_SAMPLES=Object.freeze([
 {...clone(FAMILY_OUTBOUND),id:"zsolt-home-to-david-anna",reverseId:"zsolt-david-anna-to-home",
  profile:"zsolt",title:"Zsolt · Otthon → Dávidék"},
 {...clone(FAMILY_RETURN),id:"zsolt-david-anna-to-home",reverseId:"zsolt-home-to-david-anna",
  profile:"zsolt",title:"Zsolt · Dávidék → Otthon"},
 {...clone(HOME),id:"zsolt-home-citronella-260",profile:"zsolt",
  title:"Zsolt · Otthon → Citronella utca"},
 clone(MORGAN_OUTBOUND),clone(MORGAN_RETURN)
]);

export {ZS_SAMPLES};
export function profileSamples(profile){return [...(profile==="monika"?SAMPLES:ZS_SAMPLES),...familyIITemplates(profile)]}
