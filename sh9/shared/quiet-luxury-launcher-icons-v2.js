/* Quiet Luxury V2 launcher tiles. Preserve native icons and all click handlers.
   Switch only after all 12 decorative images for the selected profile decode. */
(function(w,d){
'use strict';
const root=d.documentElement,icons={"Egészség":"health","Biztonság":"shield","Utazás":"travel","Szórakozás":"entertainment","Bevásárlás":"shopping","Sport":"sport","Wallet":"wallet","Kapcsolatok":"contacts","Életmód":"household","Táplálkozás":"nutrition","Aktivitás":"activity","Alvás":"sleep"},base='/berlet-app/sh9/shared/quiet-luxury-v2/tiles/';
let generation=0,active='',pending='',frame=0,attached=[];
function profile(){try{const p=w.localStorage.getItem('hh-profile');if(p==='m'||p==='z')return p}catch(_){}return root.dataset.sh9GoldenProfile==='m'||root.dataset.lpvOwner==='m'?'m':'z'}
function clear(){generation++;active='';pending='';for(const img of attached)img.remove();attached=[];delete root.dataset.qlLauncherIcons;delete root.dataset.qlLauncherIconOwner}
function sync(){frame=0;const enabled=root.dataset.shoQuietLuxury==='on'&&d.body?.dataset.lpModule==='launcher';if(!enabled){if(active||pending||attached.length)clear();return}const p=profile();if(active===p||pending===p)return;clear();
 const tiles=Array.from(d.querySelectorAll('.module-grid>.tile[data-module]'));if(tiles.length!==12||new Set(tiles.map(t=>t.dataset.module)).size!==12||tiles.some(t=>!icons[t.dataset.module]||!t.querySelector('.sym')))return;
 const token=generation;pending=p;
 Promise.all(tiles.map(t=>new Promise((resolve,reject)=>{const img=new w.Image();img.className='ql-launcher-v2-icon';img.alt='';img.setAttribute('aria-hidden','true');img.width=256;img.height=256;img.onload=()=>img.naturalWidth===256&&img.naturalHeight===256?resolve({img,host:t.querySelector('.sym')}):reject(Error('dimensions'));img.onerror=reject;img.src=base+icons[t.dataset.module]+'-'+p+'.svg'+(t.dataset.module==='Kapcsolatok'?'?v=5-ruby-envelope':'')}))).then(items=>{
  if(token!==generation||root.dataset.shoQuietLuxury!=='on'||profile()!==p||items.some(x=>!x.host?.isConnected))return;
  for(const {img,host} of items){host.append(img);attached.push(img)}
  active=p;pending='';root.dataset.qlLauncherIconOwner=p;root.dataset.qlLauncherIcons='on';
 }).catch(()=>{if(token===generation){pending='';root.dataset.qlLauncherIcons='fallback'}});
}
function schedule(){if(!frame)frame=w.requestAnimationFrame(sync)}
function start(){schedule();new MutationObserver(schedule).observe(root,{attributes:true,attributeFilter:['data-sho-quiet-luxury','data-sh9-golden-profile','data-lpv-owner','data-hh-profile']});w.addEventListener('healthhub:profile-changed',schedule);d.addEventListener('healthhub:profile-changed',schedule);w.addEventListener('storage',e=>{if(e.key==='hh-profile')schedule()});w.addEventListener('pageshow',schedule)}
if(d.readyState==='loading')d.addEventListener('DOMContentLoaded',start,{once:true});else start();
})(window,document);
