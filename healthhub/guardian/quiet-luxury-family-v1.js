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
 const selected=root.dataset.guardianProfile;
 const profile=selected==='m'?'monika':selected==='z'?'zsolt':null;
 if(!profile)return '—';
 if(fix?.profile!==profile||fix.stale||!Number.isFinite(fix.ts)||fix.ts>now+5000||now-fix.ts>25000||!Number.isFinite(fix.speedKmh)||fix.speedKmh<0||fix.speedKmh>200)return '—';
 return Math.round(fix.speedKmh)+' km/h';}catch(_){return '—'}
}
function weather(now){
 try{const x=w.SHO_QL_WEATHER_V1?.read(now),at=Date.parse(x?.at||'');
 if(!Number.isFinite(at)||at>now+60000||now-at>3600000||!Number.isFinite(x.temp)||x.temp< -70||x.temp>65||!['MetNet.hu','wttr.in'].includes(x.source))return null;
 return {value:Math.round(x.temp)+'°C',condition:String(x.condition||'Weather').slice(0,24),detail:'Budapest III. · '+String(x.condition||'').slice(0,40)+' · '+String(x.source||'')};}catch(_){return null}
}
function reset(){d.getElementById('qlSpeed')?.remove();d.getElementById('qlWeather')?.remove();d.getElementById('qlGuardianBrand')?.remove();delete root.dataset.qlFamilyReady;}
function paint(){
 const pack=d.getElementById('guardianTrioV845'),host=d.getElementById('guardianDevicePackLogoV1054');
 if(root.dataset.shoQuietLuxury!=='on'||root.dataset.sh9Transit==='on'){
 reset();return;
 }
 if(!pack||!host||host.parentElement!==pack||root.dataset.hhGuardianLandscapeV1070!=='on'||!d.getElementById('guardianSmartMatchMicroV1')||!ids.every(id=>d.getElementById(id)?.parentElement===pack)){reset();return;}
 if(!d.getElementById('qlGuardianBrand')){
 const brand=d.createElement('div');brand.id='qlGuardianBrand';brand.setAttribute('data-sh9-no-translate','');brand.setAttribute('role','group');brand.setAttribute('aria-label','Family Guard');
 const settings=d.createElement('button');settings.id='qlGuardianSettings';settings.type='button';settings.setAttribute('aria-label','Family Guard beállítások');settings.title='Family Guard beállítások';
 settings.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path stroke-linejoin="round" d="M10 3h4l.5 2.5 2 .9 2.3-1.1 2 3.5-1.8 1.8v2.8l1.8 1.8-2 3.5-2.3-1.1-2 .9L14 21h-4l-.5-2.5-2-.9-2.3 1.1-2-3.5L5 13.4v-2.8L3.2 8.8l2-3.5 2.3 1.1 2-.9L10 3Z"/><circle cx="12" cy="12" r="3.3"/></svg>';
 settings.addEventListener('click',()=>{const panel=d.getElementById('guardianAdminControlsV963');if(panel){panel.open=true;panel.scrollIntoView({block:'start',behavior:'auto'});}});brand.append(settings);host.prepend(brand);
 }
 if(!d.getElementById('qlSpeed'))pack.append(tile('qlSpeed','Speed','speed'));
 if(!d.getElementById('qlWeather'))pack.append(tile('qlWeather','Weather','weather'));
 if(root.dataset.qlFamilyReady!=='on')root.dataset.qlFamilyReady='on';
 void w.SHO_QL_WEATHER_V1?.refresh();
 const now=Date.now(),s=d.getElementById('qlSpeed'),wx=d.getElementById('qlWeather'),data=weather(now);
 s.querySelector('strong').textContent=speed(now);wx.querySelector('strong').textContent=data?.value||'—';
 wx.title=data?.detail||'Nincs friss SHO időjárásadat';wx.setAttribute('aria-label',(data?.value||'—')+' · '+wx.title);
 wx.querySelector('small').textContent=data?.condition||'Weather';
}
function start(){
 let scheduled=false;
 const pending=()=>root.dataset.shoQuietLuxury==='on'&&root.dataset.sh9Transit!=='on'&&root.dataset.qlFamilyReady!=='on';
 const bootObserver=new MutationObserver(()=>{if(pending())schedule()});
 function schedule(){if(scheduled)return;scheduled=true;w.requestAnimationFrame(()=>{scheduled=false;if(pending())paint()})}
 function sync(){paint();if(pending())schedule()}
 // The native controls may mount just after DOMContentLoaded. React to their actual
 // insertion/landscape readiness rather than waiting for the two-second data poll.
 bootObserver.observe(d.body,{childList:true,subtree:true});
 bootObserver.observe(root,{attributes:true,attributeFilter:['data-hh-guardian-landscape-v1070']});
 sync();
 w.setInterval(()=>{if(!d.hidden)paint()},2000);
 new MutationObserver(sync).observe(root,{attributes:true,attributeFilter:['data-sho-quiet-luxury','data-guardian-profile','data-sh9-transit']});
 d.addEventListener('visibilitychange',sync);w.addEventListener('storage',sync);
}
 if(d.readyState==='loading')d.addEventListener('DOMContentLoaded',start,{once:true});else start();
})(window,document);
