/* Family Guard opt-in layout. Reuses authorized GPS and existing weather cache. */
(function(w,d){
'use strict';
const root=d.documentElement,ids=['guardianBatteryV841','guardianGpsCardV845','guardianHealthCardV845','guardianPackOtaV1053','guardianPackWifiV1053','guardianPackMobileV1053','guardianPackBluetoothV1053','guardianPackCloudV1053'];
const ns='http://www.w3.org/2000/svg';
function tile(id,label,icon){
 const el=d.createElement('div');el.id=id;el.className='ql-extra-tile';
 const svg=d.createElementNS(ns,'svg'),use=d.createElementNS(ns,'use');svg.setAttribute('viewBox','0 0 64 64');svg.setAttribute('aria-hidden','true');use.setAttribute('href','../../sh9/shared/quiet-luxury-icons-v1.svg#'+icon);svg.append(use);
 const value=d.createElement('strong');value.textContent='—';const cap=d.createElement('small');cap.textContent=label;el.append(svg,value,cap);return el;
}
function speed(now){
 try{const fix=w.HH_GUARDIAN_PROFILE_FOLLOW_V837?.latestAuthorizedSelectedFix;
 const profile=root.dataset.guardianProfile==='m'?'monika':'zsolt';
 if(fix?.profile!==profile||fix.stale||!Number.isFinite(fix.ts)||fix.ts>now+5000||now-fix.ts>25000||!Number.isFinite(fix.speedKmh)||fix.speedKmh<0||fix.speedKmh>200)return '—';
 return Math.round(fix.speedKmh)+' km/h';}catch(_){return '—'}
}
function weather(now){
 try{const x=JSON.parse(w.localStorage.getItem('sho-weather-budapest-v34')||'null'),at=Date.parse(x?.at||'');
 if(!Number.isFinite(at)||at>now+60000||now-at>3600000||!Number.isFinite(x.temp)||x.temp< -70||x.temp>65)return null;
 return {value:Math.round(x.temp)+'°C',detail:'Budapest III. · '+String(x.condition||'').slice(0,40)};}catch(_){return null}
}
function paint(){
 const pack=d.getElementById('guardianTrioV845'),host=d.getElementById('guardianDevicePackLogoV1054');
 if(root.dataset.shoQuietLuxury!=='on'||root.dataset.sh9Transit==='on'){
 d.getElementById('qlSpeed')?.remove();d.getElementById('qlWeather')?.remove();delete root.dataset.qlFamilyReady;return;
 }
 if(!pack||!host||!d.getElementById('guardianSmartMatchMicroV1')||!ids.every(id=>d.getElementById(id)?.parentElement===pack))return;
 if(!d.getElementById('qlSpeed'))pack.append(tile('qlSpeed','Speed','speed'),tile('qlWeather','Weather','weather'));
 root.dataset.qlFamilyReady='on';
 const now=Date.now(),s=d.getElementById('qlSpeed'),wx=d.getElementById('qlWeather'),data=weather(now);
 s.querySelector('strong').textContent=speed(now);wx.querySelector('strong').textContent=data?.value||'—';
 wx.title=data?.detail||'Nincs friss SHO időjárásadat';wx.setAttribute('aria-label',wx.title);
}
function start(){paint();w.setInterval(()=>{if(!d.hidden)paint()},2000);new MutationObserver(paint).observe(root,{attributes:true,attributeFilter:['data-sho-quiet-luxury','data-guardian-profile','data-sh9-transit']});d.addEventListener('visibilitychange',paint);w.addEventListener('storage',paint)}
 if(d.readyState==='loading')d.addEventListener('DOMContentLoaded',start,{once:true});else start();
})(window,document);
