/* Calendar's read-only host for the real Family Guard renderer. No app boot,
 * health polling, device registration, GPS sensors, or new sharing consent. */
(function(w,d){
 'use strict';
 if(w.parent===w)return;
 const origin=w.location.origin;
 const profile=()=>{try{return w.localStorage.getItem('hh-profile')}catch(_){return null}};
 const $=id=>d.getElementById(id);
 let current=null,loading=false,loaded=false;
 function message(text){const e=$('guardianMapMessage');if(e){e.textContent=text;e.hidden=!text}}
 function valid(value){
  const p=value?.place;
  return value?.kind==='sho-guardian-calendar-map-v1'&&['z','m'].includes(value.profile)&&value.profile===profile()&&
   typeof p?.name==='string'&&p.name.trim().length>0&&p.name.length<=220&&
   Number.isFinite(p.lat)&&Math.abs(p.lat)<=90&&Number.isFinite(p.lng)&&Math.abs(p.lng)<=180&&typeof p.confirmed==='boolean';
 }
 function load(src,scope){return new Promise((resolve,reject)=>{
  if(!valid(current)){reject(Error('profile_changed'));return}
  const s=d.createElement('script');s.src=src;if(scope)s.dataset.shoThemeScope=scope;
  s.onload=()=>valid(current)?resolve():reject(Error('profile_changed'));s.onerror=()=>reject(Error('map_script'));d.head.append(s);
 })}
 async function boot(){
  if(loading||loaded)return;
  loading=true;
  try{
   d.documentElement.dataset.guardianProfile=current.profile;
   await load('../../sh9/shared/quiet-luxury-engine-v1.js?v=2','familyGuard');
   await load('https://cdn.jsdelivr.net/npm/maplibre-gl@4.7.1/dist/maplibre-gl.js');
   await load('./guardian.js?v=20261228-shared-preview-1');
   if(!valid(current)||!w.HH_GUARDIAN_V761?.setPreviewDestination(current.place))throw Error('map_not_ready');
   loaded=true;
   // Same authorized read-only Family Guard overlays; missing auth is not a
   // reason to invent a location or request a new location permission.
   try{
    await load('../golden-standard-avatars-v529.js?v=529-existing-photos');
    await load('../central-vault/config.js?v=785-family-live-publishable');
    await load('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.57.2/dist/umd/supabase.min.js');
    await load('./guardian-gps-routes-v1177.js?v=1178-monika-outlook-primary');
    await load('./guardian-native-dropbox-v156.js?v=1178-outlook-only-no-gmail-bridge');
    await load('./guardian-gps-router-v1177.js?v=1178-outlook-only');
    await load('./guardian-live-v785.js?v=20261228-read-only-preview-1');
    const sharedMap=w.HH_GUARDIAN_V761?.map;
    if(sharedMap?.getLayer('guardian-route-line'))w.HH_GUARDIAN_LIVE_V785?.mountMap(sharedMap);
    await load('./guardian-profile-follow-v837.js?v=1181-stable-selected&native=156&router=1177&owner=v1174&last-known=1196');
   }catch(_){/* destination map remains available without Family Live */}
   try{await load('./guardian-satellite-v1033.js?v=1052-compact-attribution-mobile')}catch(_){}
   if(!valid(current))throw Error('profile_changed');
  }catch(_){message('A Family Guard térkép nem érhető el.')}
  finally{loading=false}
 }
 w.addEventListener('message',e=>{
  if(e.origin!==origin||e.source!==w.parent||!valid(e.data))return;
  current=e.data;
  if(loaded)w.HH_GUARDIAN_V761?.setPreviewDestination(current.place);
  else void boot();
 });
 $('guardianMapSizeToggleV864')?.addEventListener('click',()=>w.parent.postMessage({kind:'sho-guardian-calendar-map-expand-v1'},origin));
 w.addEventListener('storage',e=>{if(e.key==='hh-profile'&&current&&current.profile!==profile()){current=null;message('A profil megváltozott.');}});
})(window,document);
