/* Smart Match vehicle art: presentation only; no new API or location requests. */
(function(root){
"use strict";
function selectVehicleArt(mode, selection, observation, now) {
 const fallback=mode==="bus"?{asset:"bus-generic.webp",kind:"unknown",label:"Busz · típus nem ismert"}:{asset:null,kind:"unknown",label:mode==="tram"?"Villamos · típus nem ismert":mode==="hev"?"HÉV":"Jármű"};
 // A verified, fresh observation must match the exact selected trip and vehicle.
 // Never infer model/age from line number, wheelchair access, or a nearby vehicle.
 const ids=x=>typeof x==="string"&&x.length>0&&x.length<=160;
 if(!selection||!observation||!ids(selection.tripId)||!ids(selection.vehicleId)||!ids(selection.routeId)||!/^\d{8}$/.test(selection.serviceDate||"")||!Number.isSafeInteger(selection.scheduledMs)||!Number.isSafeInteger(now)||Math.abs(selection.scheduledMs-now)>7200000||observation.mode!==mode||observation.tripId!==selection.tripId||observation.vehicleId!==selection.vehicleId||observation.routeId!==selection.routeId||observation.serviceDate!==selection.serviceDate||observation.scheduledMs!==selection.scheduledMs||!Number.isSafeInteger(observation.observedMs)||observation.observedMs>now+10000||now-observation.observedMs>=90000||typeof observation.model!=="string")return fallback;
 const m=observation.model.trim().toLowerCase().replace(/\s+/g," ");
 const bus={"mercedes-benz conecto":"bus-01.webp","volvo 7700":"bus-02.webp","volvo 7900":"bus-03.webp"};
 const modern={"caf ur bos":"tram-modern-generic.webp","caf urbos":"tram-modern-generic.webp","siemens combino supra":"tram-modern-generic.webp"};
 const classic={"čkd tatra t5c5":"tram-classic-generic.webp","čkd tatra t5c5k2":"tram-classic-generic.webp","tatra t5c5":"tram-classic-generic.webp","tatra t5c5k2":"tram-classic-generic.webp","tw6000":"tram-classic-generic.webp","tw6100":"tram-classic-generic.webp","ganz kcsv7":"tram-classic-generic.webp","ganz ics":"tram-classic-generic.webp"};
 const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
 if(mode==="bus"&&own(bus,m))return {asset:bus[m],kind:"model",label:observation.model.trim()};
 if(mode==="tram"&&own(modern,m))return {asset:modern[m],kind:"modern",label:"Új típusú villamos"};
 if(mode==="tram"&&own(classic,m))return {asset:classic[m],kind:"classic",label:"Régi típusú villamos"};
 return fallback;
}
// User-approved BKK UI categories, based on the planned trip accessibility flag.
function plannedTramArt(floor,line){
 // Explicit, user-approved 2B artwork preference; this is illustration only,
 // not evidence of the actual vehicle or its accessibility.
 if(String(line||"").trim().toUpperCase()==="2B")return {asset:"tram-classic-generic.webp",kind:"classic",label:"Régi villamos · 2B illusztráció"};

 if(floor==="low")return {asset:"tram-modern-generic.webp",kind:"modern",label:"Új villamos"};
 if(floor==="high")return {asset:"tram-classic-generic.webp",kind:"classic",label:"Régi villamos"};
 return {asset:"tram-modern-generic.webp",kind:"illustration",label:"Villamos"};
}
const api=Object.freeze({selectVehicleArt,plannedTramArt});
if(typeof module==='object'&&module.exports)module.exports=api;
else root.HH_SMART_MATCH_VEHICLE_ART_V1=api;
})(typeof window==='undefined'?globalThis:window);
