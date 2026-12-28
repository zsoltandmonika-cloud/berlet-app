/* Family Guard v785: previous GPS remains opt-in; optional authenticated Family Live hooks. */
(function(w,d){
'use strict';
const $=id=>d.getElementById(id);
const calendarPreview=d.documentElement?.dataset?.guardianMapPreview==='on';
let calendarDestination=null,calendarPin=null;
const neutral=[19.0467,47.5060]; // Budapest city-center discovery view, NOT a family or device coordinate.
let map=null,marker=null,watchId=null,active=false,hasFix=false,follow=true,threeD=true,path=[],distance=0,ready=false,last=null;
let gpsSession=0,fallbackAttempted=false,fallbackPending=false,lastBrowserFixAt=0;
let ownTransitTag=null,ownSpeedTag=null,lastOwnTransitFix=null;
const status=$('guardianStatus'),mapError=$('guardianMapMessage');
function name(){return w.localStorage&&w.localStorage.getItem('hh-profile')==='m'?'Mónika':'Zsolt'}
function theme(){
 const monika=name()==='Mónika';
 d.documentElement.dataset.guardianProfile=monika?'m':'z';
 $('guardianProfile').textContent=name();
 const avatars=w.HH_GOLDEN_AVATARS_V529,avatar=$('guardianAvatar');
 if(avatars&&avatar)avatar.src=monika?avatars.m:avatars.z;
 // The decorative Hero monitor always uses the two verified original HH avatars.
 if(avatars){
  const hz=$('guardianHeroZsolt'),hm=$('guardianHeroMonika');
  if(hz)hz.src=avatars.z;
  if(hm)hm.src=avatars.m;
 }
 const switcher=$('guardianProfileSwitch');
 if(switcher){
  switcher.textContent=name()+' ⇄';
  const next=monika?'Zsolt':'Mónika';
  switcher.title='Profilváltás: '+next;
  switcher.setAttribute('aria-label','Egyérintéses profilváltás '+next+' profiljára');
 }
 const mine=$('guardianMePhoto'),other=$('guardianOtherPhoto');
 if(avatars){
  if(mine)mine.src=monika?avatars.m:avatars.z;
  if(other)other.src=monika?avatars.z:avatars.m;
 }
 $('guardianMeName').textContent=name()+' · saját telefon';
 $('guardianOtherName').textContent=monika?'Zsolt':'Mónika';
 if(marker&&marker.getElement){
  const node=marker.getElement();
  const img=node.querySelector('img');
  const label=node.querySelector('.guardian-position-label');
  if(img&&avatars)img.src=monika?avatars.m:avatars.z;
  if(label)label.textContent=name();
  node.setAttribute('data-guardian-person',monika?'m':'z');
  node.setAttribute('aria-label',name()+' · saját készülék GPS-pozíciója');
 }

}
function gpsDiagnostic(state,code){
 try{w.localStorage.setItem('hh-service-guardian-gps-v806',JSON.stringify({
  at:new Date().toISOString(),state,errorCode:[1,2,3].includes(code)?code:null
 }))}catch(_){}
}
function report(s){
 status.textContent=s;
 const own=$('guardianMeState'),card=$('guardianMeCard');
 if(own)own.textContent=hasFix&&active?'Élő GPS · ezen a telefonon':active?'GPS-jelre vár':'GPS kikapcsolva / utolsó ismert';
 if(card)card.classList.toggle('live',active&&hasFix);
}
function message(s){mapError.textContent=s;mapError.hidden=!s}
function renderButtons(){
 if(calendarPreview){
  $('guardianFollow')?.setAttribute('aria-pressed',String(follow));
  $('guardian3D')?.setAttribute('aria-pressed',String(threeD));
  return;
 }
 const retry=$('guardianRetryGps812');
 if(retry){retry.hidden=!active||hasFix;retry.disabled=!active||fallbackPending}
 $('guardianStart').disabled=active;
 $('guardianStop').disabled=!active;
 $('guardianLiveDot')?.classList.toggle('live',active&&hasFix);
 $('guardianFollow').setAttribute('aria-pressed',String(follow));
 $('guardianFollow').setAttribute('aria-label',!active?'Saját GPS indítása és automatikus követése':follow?'Automatikus térképkövetés kikapcsolása':'Automatikus térképkövetés bekapcsolása');
 $('guardian3D').setAttribute('aria-pressed',String(threeD));
}
function fmtLength(m){return m<1000?Math.round(m)+' m':(m/1000).toFixed(2).replace('.',',')+' km'}
function radians(x){return x*Math.PI/180}
function metres(a,b){
 const dLat=radians(b[1]-a[1]),dLon=radians(b[0]-a[0]);
 const h=Math.sin(dLat/2)**2+Math.cos(radians(a[1]))*Math.cos(radians(b[1]))*Math.sin(dLon/2)**2;
 return 6371000*2*Math.atan2(Math.sqrt(h),Math.sqrt(Math.max(0,1-h)));
}
function pathJson(){return {type:'FeatureCollection',features:path.length<2?[]:[{type:'Feature',properties:{},geometry:{type:'LineString',coordinates:path.slice()}}]}}
function draw(){
 if(!map||!ready)return;
 const src=map.getSource('guardian-route');
 if(src)src.setData(pathJson());
}
function clear(){
 path=[];distance=0;last=null;
 $('guardianDistance').textContent='0 m';draw();
}
function stop(temporary=false){
 gpsSession++;fallbackPending=false;fallbackAttempted=false;
 const old=watchId;watchId=null;active=false;hasFix=false;
 if(old!==null&&w.navigator.geolocation)w.navigator.geolocation.clearWatch(old);
 renderButtons();gpsDiagnostic(temporary?'paused':'stopped');report('GPS kikapcsolva');
 $('guardianMapLabel').textContent=marker?'UTOLSÓ MÉRT HELY · NEM ÉLŐ':(threeD?'3D':'SÍK')+' BUDAPEST · FELFEDEZŐ NÉZET';
 if(w.HH_GUARDIAN_LIVE_V785){
  if(temporary&&typeof w.HH_GUARDIAN_LIVE_V785.onGpsPaused==='function')w.HH_GUARDIAN_LIVE_V785.onGpsPaused();
  else w.HH_GUARDIAN_LIVE_V785.onGpsStopped();
 }
}
function makeOwnPositionNode(){
 // This represents the location of THIS DEVICE only. The profile is a visual
 // identity selection; it does not fetch or imply a second person's location.
 const labelText=name(),isMonika=labelText==='Mónika';
 const el=d.createElement('div');
 el.className='guardian-position guardian-own-position-v862';
 el.setAttribute('data-guardian-person',isMonika?'m':'z');
 el.setAttribute('role','img');
 el.setAttribute('aria-label',labelText+' · saját készülék GPS-pozíciója');
 const photo=d.createElement('span');photo.className='guardian-position-photo';
 const avatars=w.HH_GOLDEN_AVATARS_V529;
 if(avatars){
  const img=d.createElement('img');img.alt='';
  img.src=isMonika?avatars.m:avatars.z;
  photo.appendChild(img);
 }
 const badge=d.createElement('span');
 badge.className='guardian-position-label';badge.textContent='';
 const ownName=d.createElement('span');ownName.className='hh-own-transit-name-v862';
 ownName.textContent=labelText;
 const route=d.createElement('span');route.className='hh-own-transit-route-v862';route.hidden=true;
 const speed=d.createElement('span');speed.className='hh-own-transit-speed-v862';speed.hidden=true;
 badge.append(ownName,route,speed);ownTransitTag=route;ownSpeedTag=speed;
 el.appendChild(photo);el.appendChild(badge);
 return el;
}
function paintOwnTransit(pos){
 const route=ownTransitTag,speed=ownSpeedTag;
 if(!route||!speed)return;
 const selected=name()==='Mónika'?'monika':'zsolt';
 const deviceOwner=w.HH_GUARDIAN_LIVE_V785?.boundProfile||null;
 // Never attach a different household member's journey to THIS device marker.
 const state=deviceOwner&&deviceOwner!==selected?null:
  w.HH_GUARDIAN_ACTIVE_TRANSIT_V862?.getStatus?.(selected)||null;
 if(state&&state.expires>Date.now()){
  const ico=state.mode==='tram'?'🚋':state.mode==='bus'?'🚌':
   state.mode==='metro'?'🚇':state.mode==='trolley'?'🚎':
   state.mode==='hev'?'🚈':state.mode==='rail'?'🚆':'🚏';
  route.dataset.mode=state.mode;
  route.textContent=ico+' '+state.route+' · '+(state.onboard?'felszálltam':'tervezett');
  route.hidden=false;
 }else{route.hidden=true;route.textContent=''}
 const c=pos?.coords||{},value=c.speed;
 const kmh=typeof value==='number'&&Number.isFinite(value)&&value>=0&&
  value<=55.5556&&Number.isFinite(c.accuracy)&&c.accuracy<=40?value*3.6:null;
 if(kmh!==null&&kmh>5){
  speed.textContent=Math.round(kmh)+' km/h · GPS';speed.hidden=false;
 }else{speed.textContent='';speed.hidden=true}
}
// A viewed family profile is not proof of physical GPS ownership.
function remoteOnlyMonikaView(){
 const ua=String(w.navigator?.userAgent||'');
 return name()==='Mónika'&&(!/Android/i.test(ua)||
  w.HH_GUARDIAN_LIVE_V785?.boundProfile!=='monika');
}
function onPosition(pos){
 if(!active)return;
 // A physical phone keeps reporting ONLY its already-approved owner while
 // another family member is selected for viewing. Do not paint this phone's
 // GPS as the selected remote person or move the remote map camera.
 const physicalOwner=w.HH_GUARDIAN_LIVE_V785?.boundProfile||null;
 const selectedOwner=name()==='Mónika'?'monika':'zsolt';
 if(physicalOwner&&physicalOwner!==selectedOwner){
  w.HH_GUARDIAN_LIVE_V785?.onGpsFix?.(pos);
  return;
 }
 // A local browser GPS watch cannot repaint or recenter remotely viewed Monika.
 if(remoteOnlyMonikaView()){
  if(marker){try{marker.remove()}catch(_){}marker=null}
  hasFix=false;lastBrowserFixAt=0;
  return;
 }
 // Recheck if auth/device ownership finished loading after watchPosition started.
 const blocked=ownGpsBlockReason();
 if(blocked){stop();report(blocked);return}
 const ts=Number(pos&&pos.timestamp),now=Date.now();
 // Ignore cached/out-of-order data beyond Family Live's 20s freshness limit.
 // A stale callback may never be described as this owner's LIVE position.
 if(!Number.isFinite(ts)||ts<now-20000||ts>now+5000){
  hasFix=false;renderButtons();
  report('Régi vagy dátum nélküli helyadat · friss GPS-pozícióra várunk.');
  w.HH_GUARDIAN_LIVE_V785?.onGpsSignal?.('unavailable');
  return;
 }
 const c=pos.coords||{},lat=Number(c.latitude),lng=Number(c.longitude),accuracy=Number(c.accuracy);
 if(!Number.isFinite(lat)||!Number.isFinite(lng)||Math.abs(lat)>90||Math.abs(lng)>180)return;
 const coord=[lng,lat];
 // A coarse or weak (>100m) fix is a real measurement but NOT a live,
 // shareable Family Live position. Keep the timestamp/accuracy truthful.
 hasFix=Number.isFinite(accuracy)&&accuracy>=0&&accuracy<=100;
 renderButtons();
 $('guardianMapLabel').textContent=(hasFix?'SAJÁT GPS · ':'PONTATLAN MÉRÉS · NEM ÉLŐ · ')+name().toLocaleUpperCase('hu-HU');
 $('guardianAccuracy').textContent=Number.isFinite(accuracy)?Math.round(accuracy)+' m':'—';
 $('guardianUpdated').textContent=new Date(pos.timestamp||Date.now()).toLocaleTimeString('hu-HU',{hour:'2-digit',minute:'2-digit'});
 if(map){
  if(!marker){
   marker=new w.maplibregl.Marker({element:makeOwnPositionNode(),anchor:'bottom'})
    .setLngLat(coord).addTo(map);
  }else marker.setLngLat(coord);
  lastBrowserFixAt=ts;
  lastOwnTransitFix=hasFix?pos:null;
  paintOwnTransit(lastOwnTransitFix);
  const remote=w.HH_GUARDIAN_PROFILE_FOLLOW_V837;
  // Synchronously hand off visibility between native/shared and browser GPS
  // before either portrait can paint. The freshest real fix wins.
  // This physical phone's fresh browser fix is its own visible marker.
  // A selected-profile/native marker may replace it ONLY if there is
  // no newer verified local fix. Never treat a remote phone as this one.
  const remotePreferred=remote?.onLocalGpsFix?.()===true;
  setRemoteMarkerPreferred(remotePreferred);
  if(follow&&!remotePreferred&&!remoteOnlyMonikaView())
   map.easeTo({center:coord,zoom:Math.max(map.getZoom(),15),duration:850});
 }
 if(!hasFix){
  w.HH_GUARDIAN_LIVE_V785?.onGpsSignal?.('inaccurate',accuracy);
  gpsDiagnostic('paused',2);report('GPS-pontosság még nem megfelelő (100 m felett vagy ismeretlen). A térkép nem élő; új jelre várunk.');return
 }
 // Only an independently enabled Family Live module can publish a real fix.
 if(w.HH_GUARDIAN_LIVE_V785){
  w.HH_GUARDIAN_LIVE_V785.onGpsSignal?.('fix');
  w.HH_GUARDIAN_LIVE_V785.onGpsFix(pos);
 }
 // Active Transit listens to the same verified on-device fix. No extra GPS
 // watch or network upload; the event is local to this browsing context.
 try{w.dispatchEvent(new w.CustomEvent('hh-guardian-own-fix-v862',{detail:pos}))}
 catch(_){}
 // Opt-in Buddy stop alert uses the same fresh, accurate GPS fix. No extra
 // location watcher, upload, or cross-profile sharing is introduced.
 if(w.HH_BUDDY_STOP_ALERT_V815?.onGpsFix)w.HH_BUDDY_STOP_ALERT_V815.onGpsFix(pos);
 gpsDiagnostic('fix');
 report('GPS aktív · élő pozíció');
 if(!last){path.push(coord);last=coord;draw();return}
 const delta=metres(last,coord);
 if(delta>=18&&delta<1000){
  distance+=delta;last=coord;path.push(coord);
  if(path.length>2000)path.shift();
  $('guardianDistance').textContent=fmtLength(distance);draw();
 }
}
function tryNetworkFix(){
 // A second, deliberately lower-accuracy one-shot is allowed ONLY after
 // the user has started GPS and the precise watcher has timed out. It can
 // use Wi-Fi/cellular hints where satellite acquisition is slow indoors.
 // No second watch, no fake coords, no background restart, one try/session.
 if(!active||d.hidden||fallbackAttempted||fallbackPending||
    typeof w.navigator.geolocation.getCurrentPosition!=='function')return;
 fallbackAttempted=true;fallbackPending=true;renderButtons();
 const session=gpsSession;
 w.navigator.geolocation.getCurrentPosition(
  pos=>{
   if(session!==gpsSession||!active||d.hidden)return;
   fallbackPending=false;renderButtons();
   onPosition(pos); // same accuracy and freshness gates as satellite GPS
  },
  err=>{
   if(session!==gpsSession||!active||d.hidden)return;
   fallbackPending=false;renderButtons();
   if(err&&err.code===1){onGpsError(err);return}
   report('GPS-jelre vár · a hálózati helymeghatározás sem adott friss jelet. A pontos követés aktív; újrapróbálhatod.');
  },
  {enableHighAccuracy:false,maximumAge:0,timeout:12000}
 );
}
function onGpsError(err){
 if(!active)return;
 const code=err&&err.code;
 // watchPosition timeouts (3) and temporarily unavailable positions (2) do
 // NOT revoke a user-started GPS watch or Family Live consent. The browser may
 // deliver another real fix later; stop() here caused the observed ~20s drop.
 // Never display an older marker as LIVE until a fresh accurate fix arrives.
 if(code===2||code===3){
  hasFix=false;renderButtons();
  $('guardianMapLabel').textContent=marker?'UTOLSÓ MÉRT HELY · NEM ÉLŐ':'GPS-JELRE VÁR · NINCS FRISS POZÍCIÓ';
  gpsDiagnostic('paused',code);
  w.HH_GUARDIAN_LIVE_V785?.onGpsSignal?.(code===3?'timeout':'unavailable');
  report(code===3?'GPS-jelre vár · 20 mp alatt nem érkezett pozíció. Hálózati helymeghatározást is próbálunk; próbáld szabad ég alatt.'
   :'GPS-jel átmenetileg nem érhető el · hálózati helymeghatározást is próbálunk.');
  tryNetworkFix();
  return;
 }
 const text=code===1?'Helyhozzáférés megtagadva. A telefon beállításaiban engedélyezheted.'
  :'A GPS követése váratlan hiba miatt megszakadt.';
 stop();gpsDiagnostic('error',code);
 w.HH_GUARDIAN_LIVE_V785?.onGpsSignal?.(code===1?'denied':'unavailable');report(text);
}
function startWatch(){
 const session=++gpsSession;
 const geo=w.navigator.geolocation;
 watchId=geo.watchPosition(
  pos=>{if(active&&session===gpsSession&&!d.hidden)onPosition(pos)},
  err=>{if(active&&session===gpsSession&&!d.hidden)onGpsError(err)},
  {enableHighAccuracy:true,maximumAge:10000,timeout:20000}
 );
}
// Never turn the viewer's phone/computer GPS into another household member's
// marker. The selected profile is a VIEW choice, not device ownership.
function ownGpsBlockReason(){
 const live=w.HH_GUARDIAN_LIVE_V785;
 const owner=live?.boundProfile,selected=name()==='Mónika'?'monika':'zsolt';
 // v1174: a desktop/browser can report its own home coordinates, but it
 // cannot attest Monika's physical HH Connect phone. Never paint or publish
 // a Windows/Mac desktop browser fix under her name.
 const ua=String(w.navigator?.userAgent||'');
 if(selected==='monika'&&ua&&!/Android/i.test(ua))
  return 'Mónika családi GPS-e kizárólag a saját HH Connect natív helyadatából követhető ezen a számítógépen.';
 if(owner&&owner!==selected)
  return 'Ez az eszköz a '+(owner==='monika'?'Mónika':'Zsolt')+' profilhoz tartozik. A '+name()+' profilban csak a hitelesített, megosztott GPS követhető.';
 if(live?.authenticated&&!owner)
  return 'Nincs saját telefon hozzárendelve. Másik családtag követéséhez a hitelesített Family Live helyadatot használjuk.';
 return null;
}
function start(){
 if(active)return;
 const blocked=ownGpsBlockReason();
 if(blocked){gpsDiagnostic('owner-mismatch');report(blocked);return}
 if(!w.isSecureContext||!w.navigator.geolocation){gpsDiagnostic('unsupported');report('Ehhez HTTPS és GPS-hozzáférés szükséges.');return}
 gpsDiagnostic('starting');
 w.HH_GUARDIAN_LIVE_V785?.onGpsSignal?.('starting');
 active=true;hasFix=false;fallbackAttempted=false;fallbackPending=false;
 renderButtons();report('GPS-engedély kérése…');
 try{startWatch()}catch(e){stop();report('A GPS nem indítható ezen a készüléken.')}
}
function retryGps(){
 // Explicit retry keeps the Family Live owner/consent and never changes profile.
 if(!active||d.hidden||!w.navigator.geolocation)return;
 const old=watchId;watchId=null;gpsSession++;
 if(old!==null)w.navigator.geolocation.clearWatch(old);
 fallbackAttempted=false;fallbackPending=false;hasFix=false;
 renderButtons();report('Új GPS-mérés indítása · műholdas és hálózati jel keresése…');
 try{startWatch();tryNetworkFix()}
 catch(e){stop();report('GPS újrapróbálása nem sikerült. Ellenőrizd az alkalmazás helyengedélyét.')}
}
function applyView(){
 renderButtons();
 if(!calendarPreview&&!active&&!marker)$('guardianMapLabel').textContent=(threeD?'3D':'SÍK')+' BUDAPEST · FELFEDEZŐ NÉZET';
 if(!map||!ready)return;
 if(map.getLayer('guardian-buildings-3d'))map.setLayoutProperty('guardian-buildings-3d','visibility',threeD?'visible':'none');
 map.easeTo({pitch:threeD?58:0,bearing:threeD?-21:0,duration:620});
}
function locationSettings(){return {follow_map:follow,map_3d:threeD}}
function setRemoteMarkerPreferred(yes){
 if(marker&&marker.getElement){
  const el=marker.getElement();
  if(el&&el.classList)el.classList.toggle('hh-guardian-local-superseded-v837',!!yes);
 }
}
function notifySettings(){if(calendarPreview)return;try{if(typeof w.CustomEvent==='function')d.dispatchEvent(new w.CustomEvent('hh-guardian-location-settings-changed'))}catch(_){}}
function applyLocationSettings(settings){
 if(settings&&typeof settings.follow_map==='boolean')follow=settings.follow_map;
 if(settings&&typeof settings.map_3d==='boolean')threeD=settings.map_3d;
 applyView();
}
// Verified address selection pauses only camera recentering, never GPS collection or sharing.
function pauseCameraForMapSearch(){
 if(!follow)return false;
 follow=false;renderButtons();notifySettings();return true;
}
function startFollowing(){
 follow=true;renderButtons();notifySettings();
 // A verified local owner gets their own foreground GPS watch. The native
 // route is for READING family locations, not a replacement for this sensor.
 if(!ownGpsBlockReason()){
  if(!active){start();return}
  if(marker&&map)map.easeTo({center:marker.getLngLat(),zoom:Math.max(map.getZoom(),15.3),duration:750});
  return;
 }
 // A remote person's profile can only be followed through their verified
 // native GPS. Never start this device's browser GPS under their name.
 w.HH_GUARDIAN_PROFILE_FOLLOW_V837?.requestFollow?.();
}
function toggle3D(){
 threeD=!threeD;
 applyView();
 notifySettings();
}
function enableFollow(){
 const remote=w.HH_GUARDIAN_PROFILE_FOLLOW_V837;
 if(w.HH_GUARDIAN_GPS_ROUTER_V1177){
  follow=true;renderButtons();notifySettings();
  // On this physical owner's profile, Follow must revive a suspended
  // foreground browser sensor. For someone else, use only native sharing.
  if(!ownGpsBlockReason()){
   if(!active){start();return}
   if(marker&&map)map.easeTo({center:marker.getLngLat(),zoom:Math.max(map.getZoom(),15.3),duration:750});
  }else if(!remote?.requestFollow?.())report('A kiválasztott profil natív GPS-jelére várunk.');
  return;
 }
 // On the other person's profile, Follow targets ONLY their verified remote
 // marker. Never toggle the local owner's GPS watcher or follow flag off.
 if(remote?.preventWrongDeviceGps?.()){
  follow=true;renderButtons();notifySettings();
  if(!remote.requestFollow())report('A kiválasztott profil friss megosztott GPS-jelére várunk.');
  return;
 }
 if(remoteOnlyMonikaView()){
  follow=true;renderButtons();notifySettings();
  if(!remote?.requestFollow?.())report('Mónika telefonjának natív GPS-jelére várunk.');
  return;
 }
 // Following a verified profile signal moves only the camera, not phone binding.
 if(!active){
  follow=true;renderButtons();notifySettings();
  if(remote?.requestFollow())return;
  // Switching profiles must never start this physical phone's GPS for another owner.
  if(remote?.preventWrongDeviceGps()){
   report('A kiválasztott profil friss megosztott GPS-jelére várunk.');
   return;
  }
  start();return;
 }
 follow=!follow;renderButtons();notifySettings();
 if(follow&&remote?.requestFollow())return;
 if(follow&&marker&&map)
  map.easeTo({center:marker.getLngLat(),zoom:Math.max(map.getZoom(),15.3),duration:750});
}
function tapSound(){
 // Match the HH One canonical 900 Hz / 40 ms profile tap, never auto-play.
 try{
  if(w.localStorage&&w.localStorage.getItem('hh-nutrition-PREVIEW-sound')==='off')return;
  const Audio=w.AudioContext||w.webkitAudioContext;
  if(Audio){
   const audio=new Audio(),now=audio.currentTime,osc=audio.createOscillator(),gain=audio.createGain();
   osc.type='sine';osc.frequency.value=900;
   gain.gain.setValueAtTime(.0001,now);
   gain.gain.exponentialRampToValueAtTime(.012,now+.012);
   gain.gain.exponentialRampToValueAtTime(.0001,now+.075);
   osc.connect(gain);gain.connect(audio.destination);
   osc.start(now);osc.stop(now+.085);
   osc.onended=()=>audio.close().catch(()=>{});
  }
 }catch(_){}
 try{if(w.navigator&&typeof w.navigator.vibrate==='function')w.navigator.vibrate(9)}catch(_){}
}
function switchProfile(){
 const current=name()==='Mónika'?'m':'z',next=current==='m'?'z':'m';
 // A profile tap is a VIEW change, not permission to revoke the phone owner's
 // GPS. Keep the existing approved physical GPS watch alive while the other
 // profile is viewed. Only the selected map marker and local trail are reset.
 const ownPhone=w.HH_GUARDIAN_LIVE_V785?.boundProfile||null;
 const keepOwnWatch=active&&(ownPhone==='zsolt'||ownPhone==='monika');
 if(!keepOwnWatch)stop(true);
 clear();
 if(marker){marker.remove();marker=null}
 follow=true;hasFix=false;lastBrowserFixAt=0;
 try{w.localStorage.setItem('hh-profile',next)}catch(e){report('A profilváltás most nem menthető el.');return}
 tapSound();theme();renderButtons();applyGoldenMapStyle();
 // v868: one physical profile switch also restores its separately saved BKK routes.
 // A BKK-only dropdown may inspect another list, but must never recolour the skin.
 w.HH_GUARDIAN_TRANSIT_V790?.setProfile?.(next==='m'?'monika':'zsolt');
 if(w.HH_GUARDIAN_LIVE_V785)w.HH_GUARDIAN_LIVE_V785.onProfileChanged();
 $('guardianMapLabel').textContent=(threeD?'3D':'SÍK')+' BUDAPEST · FELFEDEZŐ NÉZET';
 if(map)map.easeTo({center:neutral,zoom:15.3,duration:650});
 report('GPS kikapcsolva · '+name()+' profil');
}
/* Family Guard v773: real daylight vector map, no static image replacing GPS. */
/* v781: one cartographic palette for both flat (2D) and extruded (3D) maps.
   The view toggle changes only camera geometry and extrusion visibility.
   Gender/profile affects only the route accent, not street or landscape colors. */
function mapColors(){
 const rose=name()==='Mónika';
 return {
  background:'#f1f0ed',
  water:'#9fc4f1',
  river:'#8db8eb',
  parks:'#cfe4b5',
  woods:'#bbd9a7',
  residential:'#ece9e3',
  roadLocal:'#fffdf8',
  roadSecondary:'#ffecc8',
  roadPrimary:'#f8d987',
  roadCasing:'#d0cbc0',
  rail:'#a4aeb9',
  buildingFootprint:'#bfc1c3',
  label:'#34485f',
  labelHalo:'#fffdf8',
  roofLow:'#c9cbcd',
  roofMid:'#b5b8bb',
  roofHigh:'#9fa4a9',
  track:rose?'#e63198':'#168bc9',
  glow:rose?'#ff7eca':'#64caff'
 };
}
function applyGoldenMapStyle(){
 if(!map||!ready)return;
 const colors=mapColors();
 const layers=(map.getStyle()&&map.getStyle().layers)||[];
 const paint=(id,key,value)=>{try{map.setPaintProperty(id,key,value)}catch(_){/* optional style layer */}};
 layers.forEach(function(layer){
  const id=(layer.id||'').toLowerCase();
  if(layer.type==='background')paint(layer.id,'background-color',colors.background);
  if(layer.type==='fill'){
   if(/water|lake|river/.test(id))paint(layer.id,'fill-color',colors.water);
   else if(/park|grass|garden|green/.test(id))paint(layer.id,'fill-color',colors.parks);
   else if(/wood|forest/.test(id))paint(layer.id,'fill-color',colors.woods);
   else if(/building/.test(id))paint(layer.id,'fill-color',colors.buildingFootprint);
   else if(/residential/.test(id))paint(layer.id,'fill-color',colors.residential);
  }
  if(layer.type==='line'){
   if(/waterway|river|stream|canal/.test(id))paint(layer.id,'line-color',colors.river);
   else if(/rail|tram|subway/.test(id))paint(layer.id,'line-color',colors.rail);
   else if(/road|street|highway|transportation/.test(id)){
    // OpenMapTiles transportation.class allows per-street coloring even where
    // Bright renders multiple classes in one layer; IDs provide a fallback.
    const casing=/casing|outline|border/.test(id);
    const arterial=/motorway|trunk|primary|major|expressway|highway/.test(id);
    const secondary=/secondary|tertiary|collector|medium/.test(id);
    const base=arterial?colors.roadPrimary:secondary?colors.roadSecondary:colors.roadLocal;
    const byClass=['match',['coalesce',['get','class'],''],
     ['motorway','trunk','primary'],colors.roadPrimary,
     ['secondary','tertiary'],colors.roadSecondary,
     ['minor','residential','service','living_street','unclassified'],colors.roadLocal,
     base];
    paint(layer.id,'line-color',casing?colors.roadCasing:byClass);
   }
  }
  if(layer.type==='symbol'&&layer.layout&&layer.layout['text-field']&&/road|street|highway|transportation/.test(id)){
   paint(layer.id,'text-color',colors.label);
   paint(layer.id,'text-halo-color',colors.labelHalo);
   paint(layer.id,'text-halo-width',1.3);
  }
 });
 if(map.getLayer('guardian-buildings-3d')){
  paint('guardian-buildings-3d','fill-extrusion-color',
   ['interpolate',['linear'],['coalesce',['get','render_height'],['get','height'],0],
    0,colors.roofLow,55,colors.roofMid,180,colors.roofHigh]);
 }
 if(map.getLayer('guardian-route-glow'))paint('guardian-route-glow','line-color',colors.glow);
 if(map.getLayer('guardian-route-line'))paint('guardian-route-line','line-color',colors.track);
}

function initMap(){
 if(!w.maplibregl){message('A térképmotor nem töltődött be. Ellenőrizd az internetkapcsolatot.');return}
 try{
  map=new w.maplibregl.Map({
   container:'guardianMap',style:'https://tiles.openfreemap.org/styles/bright',
   center:calendarPreview&&calendarDestination?[calendarDestination.lng,calendarDestination.lat]:neutral,zoom:calendarPreview?16.5:15.3,pitch:58,bearing:-21,antialias:true,attributionControl:false
  });
  map.addControl(new w.maplibregl.NavigationControl({showCompass:true}),'bottom-right');
  // v830: MapLibre 4.7.1 starts a compact credit control EXPANDED
  // until the user drags the map. Collapse it before first browser paint.
  // Users can still open the same linked credits by tapping its native ⓘ.
  function collapseInitialAttribution(){
   const node=d.querySelector('#guardianMap .maplibregl-ctrl-attrib.maplibregl-compact');
   if(!node)return false;
   node.classList.remove('maplibregl-compact-show');
   node.removeAttribute('open');
   return true;
  }
  // v829: MapLibre's native compact ⓘ provides required links without a strip.
  if(typeof w.maplibregl.AttributionControl==='function'){
   map.addControl(new w.maplibregl.AttributionControl({
    compact:true,
    customAttribution:'<a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">© OpenStreetMap-közreműködők</a> · <a href="https://openmaptiles.org/" target="_blank" rel="noopener noreferrer">© OpenMapTiles</a>'
   }),'top-left');
   collapseInitialAttribution();
  }
  map.on('load',function(){
   ready=true;message('');
   // Required source links open via the compact native MapLibre attribution.
   try{if(typeof map.setLight==='function')map.setLight({anchor:'viewport',color:'#fff1d9',intensity:0.67,position:[1.2,210,45]})}catch(e){}
   /* Reuse the light style's own OSM building vector source when possible.
    * Loading a duplicate vector source wastes mobile bandwidth and memory.
    * A fallback TileJSON source is used only if the basemap lacks buildings. */
   try{
    const layers=map.getStyle().layers||[];
    const existing=layers.find(l=>l['source-layer']==='building'&&l.source&&map.getSource(l.source));
    const source=existing?existing.source:'guardian-building-tiles';
    if(!existing)map.addSource(source,{type:'vector',url:'https://tiles.openfreemap.org/planet'});
    const firstLabel=layers.find(l=>l.type==='symbol'&&l.layout&&l.layout['text-field']);
    map.addLayer({
     id:'guardian-buildings-3d',type:'fill-extrusion',source,
     'source-layer':'building',minzoom:14,layout:{visibility:threeD?'visible':'none'},
     filter:['!=',['get','hide_3d'],true],
     paint:{
      'fill-extrusion-color':['interpolate',['linear'],['coalesce',['get','render_height'],['get','height'],0],0,'#c9cbcd',55,'#b5b8bb',180,'#9fa4a9'],
      'fill-extrusion-height':['interpolate',['linear'],['zoom'],14,0,16,['coalesce',['get','render_height'],['get','height'],0]],
      'fill-extrusion-base':['coalesce',['get','render_min_height'],0],
      'fill-extrusion-opacity':0.88
     }
    },firstLabel&&firstLabel.id);
   }catch(e){w.console&&w.console.warn('Guardian 3D buildings fallback',e)}
   map.addSource('guardian-route',{type:'geojson',data:pathJson()});
   map.addLayer({id:'guardian-route-glow',type:'line',source:'guardian-route',paint:{
    'line-color':name()==='Mónika'?'#fc76c3':'#5cc7ff','line-width':13,'line-opacity':0.22,'line-blur':5
   }});
   map.addLayer({id:'guardian-route-casing',type:'line',source:'guardian-route',paint:{
    'line-color':'#ffffff','line-width':8,'line-opacity':0.86
   }});
   map.addLayer({id:'guardian-route-line',type:'line',source:'guardian-route',paint:{
    'line-color':name()==='Mónika'?'#ffabd9':'#79c5ff','line-width':5.5,'line-opacity':0.95
   }});
   applyGoldenMapStyle();
   applyView();
   // v776 optional, privacy-local bookmarks: map engine remains the same.
   if(w.HH_GUARDIAN_LANDMARKS_V776)w.HH_GUARDIAN_LANDMARKS_V776.init(map);
   if(w.HH_GUARDIAN_LIVE_V785)w.HH_GUARDIAN_LIVE_V785.mountMap(map);
   if(w.HH_GUARDIAN_TRANSIT_V790)w.HH_GUARDIAN_TRANSIT_V790.mountMap(map);
   // The selected profile's verified point may arrive before MapLibre loads.
   // On every style-ready map launch, restore automatic Follow to THAT point.
   if(w.dispatchEvent&&w.CustomEvent)
    w.dispatchEvent(new w.CustomEvent('hh-guardian-map-ready-v839'));
  });
  map.on('error',function(e){if(!ready)message('Nem sikerült letölteni a térképet. GPS engedély nélkül is próbálkozhatsz később.')});
  map.on('dragstart',function(){follow=false;renderButtons();notifySettings()});
 }catch(e){message('A térkép megjelenítése nem támogatott ezen az eszközön.')}
}
// A Calendar embed uses this exact renderer and controls, but never starts
// a second GPS watch, changes owner binding, or writes Family Guard settings.
if(calendarPreview){
 follow=false;threeD=true;
 d.documentElement.dataset.guardianProfile=name()==='Mónika'?'m':'z';
 const expectedProfile=d.documentElement.dataset.guardianProfile;
 function setPreviewDestination(place){
  if(!place||typeof place.name!=='string'||!place.name.trim()||place.name.length>220||
    !Number.isFinite(place.lat)||!Number.isFinite(place.lng)||Math.abs(place.lat)>90||Math.abs(place.lng)>180||
    (name()==='Mónika'?'m':'z')!==expectedProfile)return false;
  calendarDestination={name:place.name,lat:place.lat,lng:place.lng,confirmed:place.confirmed===true};
  follow=false;renderButtons();
  if(!map)initMap();
  if(!map)return false;
  calendarPin?.remove();calendarPin=null;
  const pin=d.createElement('div');pin.className='hh-map-search-pin-v819';
  pin.textContent='📍';pin.setAttribute('aria-label',(calendarDestination.confirmed?'Úti cél: ':'Ellenőrizendő címjavaslat: ')+calendarDestination.name);
  calendarPin=new w.maplibregl.Marker({element:pin,anchor:'bottom'}).setLngLat([place.lng,place.lat]).addTo(map);
  map.easeTo({center:[place.lng,place.lat],zoom:16.5,duration:ready?450:0});
  return true;
 }
 function previewFollow(){
  follow=!follow;renderButtons();
  if(follow)w.HH_GUARDIAN_PROFILE_FOLLOW_V837?.requestFollow?.();
  else if(calendarDestination&&map)map.easeTo({center:[calendarDestination.lng,calendarDestination.lat],zoom:16.5,duration:450});
 }
 $('guardianFollow')?.addEventListener('click',previewFollow);
 $('guardian3D')?.addEventListener('click',toggle3D);
 w.addEventListener('storage',e=>{if(e.key==='hh-profile'&&(name()==='Mónika'?'m':'z')!==expectedProfile){
  calendarPin?.remove();calendarPin=null;map?.remove();map=null;ready=false;
 }});
 w.addEventListener('pagehide',()=>{calendarPin?.remove();map?.remove();map=null;ready=false});
 w.HH_GUARDIAN_V761=Object.freeze({version:'761',setPreviewDestination,
  startFollowing(){if(!follow)previewFollow()},pauseCameraForMapSearch(){follow=false;renderButtons();return true},
  getLocationSettings:locationSettings,applyLocationSettings,setRemoteMarkerPreferred,
  get map(){return map},get active(){return false},get lastGpsFixAt(){return 0},get latestOwnBrowserFix(){return null},get pointCount(){return 0}});
 renderButtons();
 return;
}
$('guardianStart').addEventListener('click',start);
const retryGpsButton=$('guardianRetryGps812');if(retryGpsButton)retryGpsButton.addEventListener('click',retryGps);
$('guardianStop').addEventListener('click',stop);
$('guardianClear').addEventListener('click',clear);
$('guardianFollow').addEventListener('click',enableFollow);
$('guardian3D').addEventListener('click',toggle3D);
$('guardianProfileSwitch').addEventListener('click',switchProfile);
if(typeof d.querySelectorAll==='function'){
 const toast=$('guardianNavToast');
 let toastTimeout=null;
 d.querySelectorAll('[data-guardian-nav-info]').forEach(function(button){
  button.addEventListener('click',function(){
   toast.textContent=button.getAttribute('data-guardian-nav-info');
   toast.hidden=false;
   if(toastTimeout)w.clearTimeout(toastTimeout);
   toastTimeout=w.setTimeout(function(){toast.hidden=true},2600);
  });
 });
}
const nativeButton=$('guardianNativeGps');
if(nativeButton&&/Android/i.test(w.navigator.userAgent||'')){
 nativeButton.hidden=false;
 nativeButton.addEventListener('click',function(){
  // Only opens native permission controls; never turns GPS on without consent.
  w.location.href='healthhubconnect://settings';
 });
}
d.addEventListener('visibilitychange',function(){if(d.hidden&&active){stop(true);report('A böngésző GPS-e szünetel · az utolsó ismert családi hely megmarad.')}});
w.addEventListener('pagehide',()=>stop(true));
w.addEventListener('storage',function(e){if(e.key==='hh-profile'){
 stop();clear();if(marker){marker.remove();marker=null}hasFix=false;lastBrowserFixAt=0;theme();
 w.HH_GUARDIAN_TRANSIT_V790?.setProfile?.(name()==='Mónika'?'monika':'zsolt');
 $('guardianMapLabel').textContent='3D BUDAPEST · FELFEDEZŐ NÉZET';
 if(w.HH_GUARDIAN_LIVE_V785)w.HH_GUARDIAN_LIVE_V785.onProfileChanged();
 if(map&&ready)applyGoldenMapStyle();
}});
// Family Live is the native Család accordion inside the existing Admin settings.
// Keep Follow and 3D on the map; no new GPS, permissions or upload side effects.
follow=true;threeD=true;
const familyPanel=$('guardianFamilyPanel');
if(familyPanel)familyPanel.hidden=false;
theme();renderButtons();initMap();
w.addEventListener?.('hh-guardian-active-transit-updated-v862',()=>{
  if(marker)paintOwnTransit(lastOwnTransitFix&&Date.now()-lastOwnTransitFix.timestamp<=20000?lastOwnTransitFix:null);
 });
w.HH_GUARDIAN_V761=Object.freeze({version:'761',startFollowing,pauseCameraForMapSearch,getLocationSettings:locationSettings,applyLocationSettings,setRemoteMarkerPreferred,get map(){return map},get active(){return active},get lastGpsFixAt(){return !remoteOnlyMonikaView()&&active&&hasFix?lastBrowserFixAt:0},get latestOwnBrowserFix(){return active&&hasFix&&lastOwnTransitFix&&Date.now()-lastOwnTransitFix.timestamp<=20000?lastOwnTransitFix:null},get pointCount(){return path.length}});
})(window,document);
