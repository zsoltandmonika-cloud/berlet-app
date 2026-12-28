import {createRoadPreview} from './calendar-road-preview.mjs?v=20261228-1';
import {straightLineKm,verifiedDeviceFix,makeCalendarHandoff,calendarEventRef} from './calendar-travel.mjs?v=20261228-2';
import '../../healthhub/guardian/guardian-smart-hub-fields-v806.js?v=1168-quiet-gps-errors&pin=829&ui=1069-label-edit';
// Calendar only supplies a destination to the existing Family Guard renderer.
// The preview is read-only and the road/BKK plan still needs a confirmed place.
export function destinationQuery(value){
 const s=typeof value==='string'?value.trim().replace(/\s+/g,' '):'';
 return s.length>=3&&s.length<=200&&!/[\u0000-\u001f\u007f]/.test(s)?s:null;
}
// If the input contains an explicit Hungarian street type, do not show
// unrelated streets (e.g. Likőr utca -> Vitéz utca). Keep ambiguous genuine
// matches for explicit confirmation; free-form POI searches remain unchanged.
const streetTypes='utca|ut|ter|korut|koz|setany|fasor|rakpart|sor|lepcso|park|dulo';
const foldAddress=value=>typeof value==='string'?value.normalize('NFD').replace(/\p{M}/gu,'').toLocaleLowerCase('hu-HU').replace(/[^\p{L}\p{N}]+/gu,' ').trim():'';
function explicitStreetQuery(query){
 const text=foldAddress(query);
 return new RegExp('\\b(?:'+streetTypes+')\\b','u').test(text)?text:null;
}
function streetMatches(query,properties){
 if(!query)return true;
 const street=foldAddress(properties.street||properties.name);
 if(!street||!new RegExp('\\b(?:'+streetTypes+')
 if(raw?.type!=='FeatureCollection'||!Array.isArray(raw.features))return [];
 const seen=new Set(),out=[];
 for(const f of raw.features.slice(0,30)){
  const a=f?.geometry?.coordinates,p=f?.properties??{};
  if(!streetMatches(requiredStreet,p))continue;
  if(f?.geometry?.type!=='Point'||!Array.isArray(a)||a.length<2)continue;
  const [lng,lat]=a;
  if(!Number.isFinite(lng)||!Number.isFinite(lat)||Math.abs(lng)>180||Math.abs(lat)>90)continue;
  const name=[p.name||p.street||p.city,[p.street,p.housenumber].filter(Boolean).join(' '),p.city||p.county,p.country].filter(x=>typeof x==='string'&&x.trim()).filter((x,i,a)=>a.indexOf(x)===i).join(' · ').slice(0,220);
  const key=lng+','+lat;if(!name||seen.has(key))continue;
  seen.add(key);out.push({name,lng,lat});if(out.length===6)break;
 }
 return out;
}
export function createCalendarMap(location,{en=false,isActive=()=>true,profile=null,eventStart=null,eventRef=null,roadRequest=null}={}){
 const tr=(hu,english)=>en?english:hu;
 const make=(tag,label='',klass='')=>{const el=document.createElement(tag);el.textContent=label;if(klass)el.className=klass;return el};
 const panel=make('div','','co-event-map-preview');
 const open=make('button',tr('Térkép újranyitása','Reopen map'),'co-calendar-map');open.type='button';
 const close=make('button',tr('Bezárás','Close'),'co-calendar-map');close.type='button';close.hidden=true;
 const expand=make('button',tr('Nagyítás','Expand'),'co-calendar-map');expand.type='button';expand.hidden=true;
 const status=make('p','','co-caption');status.setAttribute('role','status');
 const results=make('div','','co-event-map-results');
 const canvas=make('div','','co-event-map-canvas');canvas.hidden=true;
 canvas.setAttribute('aria-label',tr('Esemény helyszínének térképe','Event location map'));
 const distance=make('button',tr('Távolság innen','Distance from here'),'co-calendar-map');distance.type='button';distance.hidden=true;
 const guardian=make('button',tr('Útvonaltervezés · Family Guard','Plan route · Family Guard'),'co-calendar-map');guardian.type='button';guardian.hidden=true;
 const distanceStatus=make('p','','co-caption');distanceStatus.setAttribute('role','status');
 const roadHost=make('div','','co-event-road-host');
 panel.append(open,close,expand,status,results,canvas,distance,guardian,distanceStatus,roadHost);
 let frame=null,preview=null,controller=null,serial=0,observer=null,selected=null;
 const active=()=>{try{return panel.isConnected&&isActive()&&['z','m'].includes(profile)&&localStorage.getItem('hh-profile')===profile}catch{return false}};
 function dispose(){
  serial++;roadHost.replaceChildren();selected=null;distance.hidden=true;distance.disabled=false;guardian.hidden=true;distanceStatus.textContent='';controller?.abort();controller=null;preview=null;frame?.remove();frame=null;canvas.hidden=true;expand.hidden=true;canvas.classList.remove('co-event-map-expanded');
  results.replaceChildren();status.textContent='';open.disabled=false;close.hidden=true;
  expand.textContent=tr('Nagyítás','Expand');
 }
 function checkActive(){if(!active()){dispose();observer?.disconnect();observer=null;window.removeEventListener('message',onFrameMessage);window.removeEventListener('storage',checkActive)}}
 function watch(){
  if(observer)return;
  observer=new MutationObserver(checkActive);
  observer.observe(document.body,{childList:true,subtree:true});
  window.addEventListener('message',onFrameMessage);
  window.addEventListener('storage',checkActive);
 }
 close.onclick=dispose;
 distance.onclick=()=>{
  if(!active()||!selected)return;
  if(!navigator.geolocation){distanceStatus.textContent=tr('A helymeghatározás nem érhető el.','Location is unavailable.');return}
  const ticket=serial;distance.disabled=true;
  distanceStatus.textContent=tr('Aktuális hely meghatározása…','Getting current location…');
  const finish=text=>{if(ticket===serial&&active()){distanceStatus.textContent=text;distance.disabled=false}};
  navigator.geolocation.getCurrentPosition(pos=>{
   if(ticket!==serial||!active())return;
   const fix=verifiedDeviceFix(pos),km=fix?straightLineKm(fix,selected):null;
   finish(km===null?tr('Nincs megfelelő pontosságú friss GPS-adat.','No sufficiently accurate fresh GPS fix.'):tr('Légvonalban: ','Straight-line distance: ')+new Intl.NumberFormat(en?'en-GB':'hu-HU',{maximumFractionDigits:1}).format(km)+' km');
  },()=>finish(tr('A helymeghatározás sikertelen vagy nincs engedélyezve.','Location failed or permission was denied.')),{enableHighAccuracy:true,maximumAge:0,timeout:12000});
 };
 guardian.onclick=()=>{
  if(!active()||!selected)return;
  const draft=makeCalendarHandoff({destination:selected,profile,eventStart});
  if(!draft)return;
  const bound=calendarEventRef(eventRef);
  if(bound&&bound.profile===profile&&Date.parse(bound.at)===Date.parse(eventStart))draft.calendarEvent=bound;
  try{
   sessionStorage.setItem('sh9-bkk-grand-planner-handoff-v1',JSON.stringify(draft));
   window.location.assign(new URL('../../healthhub/guardian/#hhSmartHubDestinationV802',window.location.href).href);
  }catch{distanceStatus.textContent=tr('A Family Guard átadás nem sikerült.','Could not open Family Guard.')}
 };
 function toggleExpand(){
  if(!frame||!active())return;
  canvas.classList.toggle('co-event-map-expanded');
  expand.textContent=canvas.classList.contains('co-event-map-expanded')?tr('Kicsinyítés','Collapse'):tr('Nagyítás','Expand');
 }
 expand.onclick=toggleExpand;
 function onFrameMessage(e){
  if(active()&&frame&&e.origin===window.location.origin&&e.source===frame.contentWindow&&e.data?.kind==='sho-guardian-calendar-map-expand-v1')toggleExpand();
 }
 function sendPreview(){
  if(!active()||!frame||!preview||!['z','m'].includes(profile))return;
  frame.contentWindow?.postMessage({kind:'sho-guardian-calendar-map-v1',profile,place:preview},window.location.origin);
 }
 function showPreview(place,confirmed){
  if(!active()||!['z','m'].includes(profile))return;
  preview={name:place.name,lat:place.lat,lng:place.lng,confirmed};
  if(!frame){
   frame=make('iframe','','co-shared-guardian-map');
   frame.title=tr('Family Guard közös térkép','Family Guard shared map');
   frame.setAttribute('allow',"geolocation 'none'; microphone 'none'; camera 'none'");
   frame.referrerPolicy='no-referrer';
   frame.addEventListener('load',sendPreview);
   frame.src=new URL('../../healthhub/guardian/calendar-map-preview.html?v=20261228-1',window.location.href).href;
   canvas.replaceChildren(frame);
  }else sendPreview();
  canvas.hidden=false;expand.hidden=false;
 }
 function choose(place,ticket){
  if(ticket!==serial||!active())return;
  results.replaceChildren();status.textContent=place.name;
  ticket=++serial;selected=place;distance.hidden=false;guardian.hidden=!['z','m'].includes(profile);
  if(typeof roadRequest==='function')roadHost.replaceChildren(createRoadPreview({destination:place,eventStart,en,isActive:()=>active()&&ticket===serial,request:roadRequest}));
  showPreview(place,true);
 }
 open.onclick=async()=>{
  if(!active())return;
  dispose();watch();const query=destinationQuery(location);
  if(!query){status.textContent=tr('Nincs kereshető helyszín.','No searchable location.');return}
  const ticket=serial;controller=new AbortController();open.disabled=true;close.hidden=false;
  status.textContent=tr('Cím keresése…','Looking up address…');
  const shared=window.HH_SMART_HUB_FIELDS_V806?.searchUrl(query);
  if(!shared){status.textContent=tr('A Family Guard címkereső nem érhető el.','Family Guard address search unavailable.');open.disabled=false;controller=null;return}
  const url=new URL(shared);url.searchParams.set('q',query);
  const requestController=controller;
  const timer=setTimeout(()=>requestController.abort(),10000);
  try{
   const response=await fetch(url,{signal:requestController.signal,credentials:'omit',referrerPolicy:'no-referrer'});
   if(!response.ok)throw Error('geocode_failed');
   const choices=normalizeDestinations(await response.json(),query);
   if(ticket!==serial||!active())return;
   if(!choices.length){status.textContent=tr('Nem található helyszín.','Location not found.');open.disabled=false;return}
   // Show a suggested position, not a confirmed route. Addresses can be ambiguous.
   status.textContent=tr('Címjavaslat előnézete · válaszd ki a pontos helyszínt:','Suggested location preview · confirm the correct place:');
   showPreview(choices[0],false);
   for(const place of choices){const b=make('button',place.name,'co-calendar-map');b.type='button';b.onclick=()=>choose(place,ticket);results.append(b)}
  }catch{if(ticket===serial&&active()){status.textContent=tr('A címkeresés sikertelen.','Address lookup failed.');open.disabled=false}}
  finally{clearTimeout(timer);if(ticket===serial)controller=null}
 };
 queueMicrotask(()=>{if(active())open.click()});
 return panel;
}
,'u').test(street))return false;
 // Require the street name as complete consecutive tokens in the query.
 // A named venue in p.name must not override a conflicting p.street.
 return (' '+query+' ').includes(' '+street+' ');
}
export function normalizeDestinations(raw,query=''){
 const requiredStreet=explicitStreetQuery(query);
 if(raw?.type!=='FeatureCollection'||!Array.isArray(raw.features))return [];
 const seen=new Set(),out=[];
 for(const f of raw.features.slice(0,30)){
  const a=f?.geometry?.coordinates,p=f?.properties??{};
  if(f?.geometry?.type!=='Point'||!Array.isArray(a)||a.length<2)continue;
  const [lng,lat]=a;
  if(!Number.isFinite(lng)||!Number.isFinite(lat)||Math.abs(lng)>180||Math.abs(lat)>90)continue;
  const name=[p.name||p.street||p.city,[p.street,p.housenumber].filter(Boolean).join(' '),p.city||p.county,p.country].filter(x=>typeof x==='string'&&x.trim()).filter((x,i,a)=>a.indexOf(x)===i).join(' · ').slice(0,220);
  const key=lng+','+lat;if(!name||seen.has(key))continue;
  seen.add(key);out.push({name,lng,lat});if(out.length===6)break;
 }
 return out;
}
export function createCalendarMap(location,{en=false,isActive=()=>true,profile=null,eventStart=null,eventRef=null,roadRequest=null}={}){
 const tr=(hu,english)=>en?english:hu;
 const make=(tag,label='',klass='')=>{const el=document.createElement(tag);el.textContent=label;if(klass)el.className=klass;return el};
 const panel=make('div','','co-event-map-preview');
 const open=make('button',tr('Térkép újranyitása','Reopen map'),'co-calendar-map');open.type='button';
 const close=make('button',tr('Bezárás','Close'),'co-calendar-map');close.type='button';close.hidden=true;
 const expand=make('button',tr('Nagyítás','Expand'),'co-calendar-map');expand.type='button';expand.hidden=true;
 const status=make('p','','co-caption');status.setAttribute('role','status');
 const results=make('div','','co-event-map-results');
 const canvas=make('div','','co-event-map-canvas');canvas.hidden=true;
 canvas.setAttribute('aria-label',tr('Esemény helyszínének térképe','Event location map'));
 const distance=make('button',tr('Távolság innen','Distance from here'),'co-calendar-map');distance.type='button';distance.hidden=true;
 const guardian=make('button',tr('Útvonaltervezés · Family Guard','Plan route · Family Guard'),'co-calendar-map');guardian.type='button';guardian.hidden=true;
 const distanceStatus=make('p','','co-caption');distanceStatus.setAttribute('role','status');
 const roadHost=make('div','','co-event-road-host');
 panel.append(open,close,expand,status,results,canvas,distance,guardian,distanceStatus,roadHost);
 let frame=null,preview=null,controller=null,serial=0,observer=null,selected=null;
 const active=()=>{try{return panel.isConnected&&isActive()&&['z','m'].includes(profile)&&localStorage.getItem('hh-profile')===profile}catch{return false}};
 function dispose(){
  serial++;roadHost.replaceChildren();selected=null;distance.hidden=true;distance.disabled=false;guardian.hidden=true;distanceStatus.textContent='';controller?.abort();controller=null;preview=null;frame?.remove();frame=null;canvas.hidden=true;expand.hidden=true;canvas.classList.remove('co-event-map-expanded');
  results.replaceChildren();status.textContent='';open.disabled=false;close.hidden=true;
  expand.textContent=tr('Nagyítás','Expand');
 }
 function checkActive(){if(!active()){dispose();observer?.disconnect();observer=null;window.removeEventListener('message',onFrameMessage);window.removeEventListener('storage',checkActive)}}
 function watch(){
  if(observer)return;
  observer=new MutationObserver(checkActive);
  observer.observe(document.body,{childList:true,subtree:true});
  window.addEventListener('message',onFrameMessage);
  window.addEventListener('storage',checkActive);
 }
 close.onclick=dispose;
 distance.onclick=()=>{
  if(!active()||!selected)return;
  if(!navigator.geolocation){distanceStatus.textContent=tr('A helymeghatározás nem érhető el.','Location is unavailable.');return}
  const ticket=serial;distance.disabled=true;
  distanceStatus.textContent=tr('Aktuális hely meghatározása…','Getting current location…');
  const finish=text=>{if(ticket===serial&&active()){distanceStatus.textContent=text;distance.disabled=false}};
  navigator.geolocation.getCurrentPosition(pos=>{
   if(ticket!==serial||!active())return;
   const fix=verifiedDeviceFix(pos),km=fix?straightLineKm(fix,selected):null;
   finish(km===null?tr('Nincs megfelelő pontosságú friss GPS-adat.','No sufficiently accurate fresh GPS fix.'):tr('Légvonalban: ','Straight-line distance: ')+new Intl.NumberFormat(en?'en-GB':'hu-HU',{maximumFractionDigits:1}).format(km)+' km');
  },()=>finish(tr('A helymeghatározás sikertelen vagy nincs engedélyezve.','Location failed or permission was denied.')),{enableHighAccuracy:true,maximumAge:0,timeout:12000});
 };
 guardian.onclick=()=>{
  if(!active()||!selected)return;
  const draft=makeCalendarHandoff({destination:selected,profile,eventStart});
  if(!draft)return;
  const bound=calendarEventRef(eventRef);
  if(bound&&bound.profile===profile&&Date.parse(bound.at)===Date.parse(eventStart))draft.calendarEvent=bound;
  try{
   sessionStorage.setItem('sh9-bkk-grand-planner-handoff-v1',JSON.stringify(draft));
   window.location.assign(new URL('../../healthhub/guardian/#hhSmartHubDestinationV802',window.location.href).href);
  }catch{distanceStatus.textContent=tr('A Family Guard átadás nem sikerült.','Could not open Family Guard.')}
 };
 function toggleExpand(){
  if(!frame||!active())return;
  canvas.classList.toggle('co-event-map-expanded');
  expand.textContent=canvas.classList.contains('co-event-map-expanded')?tr('Kicsinyítés','Collapse'):tr('Nagyítás','Expand');
 }
 expand.onclick=toggleExpand;
 function onFrameMessage(e){
  if(active()&&frame&&e.origin===window.location.origin&&e.source===frame.contentWindow&&e.data?.kind==='sho-guardian-calendar-map-expand-v1')toggleExpand();
 }
 function sendPreview(){
  if(!active()||!frame||!preview||!['z','m'].includes(profile))return;
  frame.contentWindow?.postMessage({kind:'sho-guardian-calendar-map-v1',profile,place:preview},window.location.origin);
 }
 function showPreview(place,confirmed){
  if(!active()||!['z','m'].includes(profile))return;
  preview={name:place.name,lat:place.lat,lng:place.lng,confirmed};
  if(!frame){
   frame=make('iframe','','co-shared-guardian-map');
   frame.title=tr('Family Guard közös térkép','Family Guard shared map');
   frame.setAttribute('allow',"geolocation 'none'; microphone 'none'; camera 'none'");
   frame.referrerPolicy='no-referrer';
   frame.addEventListener('load',sendPreview);
   frame.src=new URL('../../healthhub/guardian/calendar-map-preview.html?v=20261228-1',window.location.href).href;
   canvas.replaceChildren(frame);
  }else sendPreview();
  canvas.hidden=false;expand.hidden=false;
 }
 function choose(place,ticket){
  if(ticket!==serial||!active())return;
  results.replaceChildren();status.textContent=place.name;
  ticket=++serial;selected=place;distance.hidden=false;guardian.hidden=!['z','m'].includes(profile);
  if(typeof roadRequest==='function')roadHost.replaceChildren(createRoadPreview({destination:place,eventStart,en,isActive:()=>active()&&ticket===serial,request:roadRequest}));
  showPreview(place,true);
 }
 open.onclick=async()=>{
  if(!active())return;
  dispose();watch();const query=destinationQuery(location);
  if(!query){status.textContent=tr('Nincs kereshető helyszín.','No searchable location.');return}
  const ticket=serial;controller=new AbortController();open.disabled=true;close.hidden=false;
  status.textContent=tr('Cím keresése…','Looking up address…');
  const shared=window.HH_SMART_HUB_FIELDS_V806?.searchUrl(query);
  if(!shared){status.textContent=tr('A Family Guard címkereső nem érhető el.','Family Guard address search unavailable.');open.disabled=false;controller=null;return}
  const url=new URL(shared);url.searchParams.set('q',query);
  const requestController=controller;
  const timer=setTimeout(()=>requestController.abort(),10000);
  try{
   const response=await fetch(url,{signal:requestController.signal,credentials:'omit',referrerPolicy:'no-referrer'});
   if(!response.ok)throw Error('geocode_failed');
   const choices=normalizeDestinations(await response.json());
   if(ticket!==serial||!active())return;
   if(!choices.length){status.textContent=tr('Nem található helyszín.','Location not found.');open.disabled=false;return}
   // Show a suggested position, not a confirmed route. Addresses can be ambiguous.
   status.textContent=tr('Címjavaslat előnézete · válaszd ki a pontos helyszínt:','Suggested location preview · confirm the correct place:');
   showPreview(choices[0],false);
   for(const place of choices){const b=make('button',place.name,'co-calendar-map');b.type='button';b.onclick=()=>choose(place,ticket);results.append(b)}
  }catch{if(ticket===serial&&active()){status.textContent=tr('A címkeresés sikertelen.','Address lookup failed.');open.disabled=false}}
  finally{clearTimeout(timer);if(ticket===serial)controller=null}
 };
 queueMicrotask(()=>{if(active())open.click()});
 return panel;
}
