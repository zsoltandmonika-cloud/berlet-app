import {createRoadPreview} from './calendar-road-preview.mjs?v=20261228-1';
import {straightLineKm,verifiedDeviceFix,makeCalendarHandoff,calendarEventRef} from './calendar-travel.mjs?v=20261228-2';
// Connect One calendar: explicit destination preview, no background GPS or provider writes.
// Same pinned MapLibre / OpenFreeMap and Photon stack as SHO Family Guard / Smart Travel.
const LIB='https://cdn.jsdelivr.net/npm/maplibre-gl@4.7.1/dist/maplibre-gl.js';
const CSS='https://cdn.jsdelivr.net/npm/maplibre-gl@4.7.1/dist/maplibre-gl.css';
const STYLE='https://tiles.openfreemap.org/styles/dark';
export function destinationQuery(value){
 const s=typeof value==='string'?value.trim().replace(/\s+/g,' '):'';
 return s.length>=3&&s.length<=200&&!/[\u0000-\u001f\u007f]/.test(s)?s:null;
}
export function normalizeDestinations(raw){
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
let libPromise;
function loadLibrary(){
 if(window.maplibregl)return Promise.resolve(window.maplibregl);
 if(libPromise)return libPromise;
 libPromise=new Promise((resolve,reject)=>{
  if(!document.querySelector('link[href="'+CSS+'"]')){
   const css=document.createElement('link');css.rel='stylesheet';css.href=CSS;document.head.append(css);
  }
  const script=document.createElement('script');script.src=LIB;script.async=true;
  const timer=setTimeout(()=>{script.remove();reject(Error('map_timeout'))},12000);
  script.onload=()=>{clearTimeout(timer);window.maplibregl?resolve(window.maplibregl):reject(Error('map_missing'))};
  script.onerror=()=>{clearTimeout(timer);script.remove();reject(Error('map_load'))};
  document.head.append(script);
 }).catch(e=>{libPromise=null;throw e});
 return libPromise;
}
export function createCalendarMap(location,{en=false,isActive=()=>true,profile=null,eventStart=null,eventRef=null,roadRequest=null}={}){
 const tr=(hu,english)=>en?english:hu;
 const make=(tag,label='',klass='')=>{const el=document.createElement(tag);el.textContent=label;if(klass)el.className=klass;return el};
 const panel=make('div','','co-event-map-preview');
 const open=make('button',tr('Térkép megjelenítése','Show map'),'co-calendar-map');open.type='button';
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
 let map=null,marker=null,controller=null,serial=0,observer=null,selected=null;
 const active=()=>panel.isConnected&&isActive();
 function dispose(){
  serial++;roadHost.replaceChildren();selected=null;distance.hidden=true;distance.disabled=false;guardian.hidden=true;distanceStatus.textContent='';controller?.abort();controller=null;marker?.remove();marker=null;
  map?.remove();map=null;canvas.hidden=true;expand.hidden=true;canvas.classList.remove('co-event-map-expanded');
  results.replaceChildren();status.textContent='';open.disabled=false;close.hidden=true;
  expand.textContent=tr('Nagyítás','Expand');
 }
 function watch(){
  if(observer)return;
  observer=new MutationObserver(()=>{if(!active()){dispose();observer.disconnect();observer=null}});
  observer.observe(document.body,{childList:true,subtree:true});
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
 expand.onclick=()=>{canvas.classList.toggle('co-event-map-expanded');expand.textContent=canvas.classList.contains('co-event-map-expanded')?tr('Kicsinyítés','Collapse'):tr('Nagyítás','Expand');map?.resize()};
 async function choose(place,ticket){
  if(ticket!==serial||!active())return;
  results.replaceChildren();status.textContent=place.name;
  ticket=++serial;selected=place;distance.hidden=false;guardian.hidden=!['z','m'].includes(profile);
  if(typeof roadRequest==='function')roadHost.replaceChildren(createRoadPreview({destination:place,eventStart,en,isActive:()=>active()&&ticket===serial,request:roadRequest}));
  try{
   const lib=await loadLibrary();if(ticket!==serial||!active())return;
   canvas.hidden=false;expand.hidden=false;
   map=new lib.Map({container:canvas,style:STYLE,center:[place.lng,place.lat],zoom:15,attributionControl:{compact:true}});
   marker=new lib.Marker().setLngLat([place.lng,place.lat]).addTo(map);
   map.addControl(new lib.NavigationControl({showCompass:false}),'top-right');
   map.on('error',()=>{if(ticket===serial&&active()&&!map?.isStyleLoaded())status.textContent=tr('A térkép betöltése nem teljes. A navigációs linkek továbbra is használhatók.','Map loading incomplete. Navigation links remain available.')});
  }catch{if(ticket===serial&&active()){status.textContent=tr('A térkép nem érhető el.','Map unavailable.');canvas.hidden=true;expand.hidden=true}}
 }
 open.onclick=async()=>{
  if(!active())return;
  dispose();watch();const query=destinationQuery(location);
  if(!query){status.textContent=tr('Nincs kereshető helyszín.','No searchable location.');return}
  const ticket=serial;controller=new AbortController();open.disabled=true;close.hidden=false;
  status.textContent=tr('Cím keresése…','Looking up address…');
  const url=new URL('https://photon.komoot.io/api/');url.searchParams.set('q',query);url.searchParams.set('limit','6');
  const requestController=controller;
  const timer=setTimeout(()=>requestController.abort(),10000);
  try{
   const response=await fetch(url,{signal:requestController.signal,credentials:'omit',referrerPolicy:'no-referrer'});
   if(!response.ok)throw Error('geocode_failed');
   const choices=normalizeDestinations(await response.json());
   if(ticket!==serial||!active())return;
   if(!choices.length){status.textContent=tr('Nem található helyszín.','Location not found.');open.disabled=false;return}
   // Never silently select even the first result: addresses can be ambiguous.
   status.textContent=tr('Válaszd ki a pontos helyszínt:','Confirm the correct location:');
   for(const place of choices){const b=make('button',place.name,'co-calendar-map');b.type='button';b.onclick=()=>choose(place,ticket);results.append(b)}
  }catch{if(ticket===serial&&active()){status.textContent=tr('A címkeresés sikertelen.','Address lookup failed.');open.disabled=false}}
  finally{clearTimeout(timer);if(ticket===serial)controller=null}
 };
 return panel;
}
