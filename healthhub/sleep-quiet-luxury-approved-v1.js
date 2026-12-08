/* Approved Sleep artwork and existing live RAG Buddy. Presentation only.
   Re-anchor on every native render; no new sleep metrics, data calls or listeners to private sources. */
(function(w,d){
'use strict';
const root=d.documentElement,standalone=w.location.pathname.includes('/sleep-one/');
const asset='/berlet-app/healthhub/assets/quiet-luxury/sleep-hero-approved-v1.svg?v=1';
let loaded=false,frame=0,watchedPage=null,pageObserver=null;
function owner(){
 try{return w.localStorage.getItem('hh-profile')==='m'?'m':'z'}catch(_){return root.dataset.sh9GoldenProfile==='m'?'m':'z'}
}
if(standalone){
 root.dataset.shoThemeScope='health';
 try{const p=new URLSearchParams(w.location.search);if(!p.has('shoTheme')&&!w.localStorage.getItem('sho-quiet-luxury-theme-v1'))root.dataset.shoQuietLuxury='on'}catch(_){}
}
function sync(){
 frame=0;
 const page=d.getElementById('hhSleepPage');
 if(page!==watchedPage){
  pageObserver?.disconnect();watchedPage=page;
  if(page){pageObserver=new MutationObserver(schedule);pageObserver.observe(page,{childList:true,subtree:true,attributes:true,attributeFilter:['class']})}
 }
 if(!page)return;
 const hero=page.querySelector('.hhSleepDoctorHero');
 if(!hero)return;
 const p=owner();
 if(standalone&&root.dataset.qlHealthOwner!==p)root.dataset.qlHealthOwner=p;
 if(page.dataset.qlSleepOwner!==p)page.dataset.qlSleepOwner=p;
 const art=hero.querySelector(':scope > .ql-sleep-approved-art');
 const buddy=page.querySelector('#hhSleepRagBuddyV1146');
 const enabled=loaded&&root.dataset.shoQuietLuxury==='on'&&page.classList.contains('on');
 if(!enabled){
  if(art){const top=page.querySelector('.hhSleepTop');if(buddy&&art.contains(buddy)&&top)top.append(buddy);art.remove()}
  if(hero.dataset.qlSleepHero)delete hero.dataset.qlSleepHero;
  return;
 }
 let layer=art;
 if(!layer){
  layer=d.createElement('div');layer.className='ql-sleep-approved-art';
  const img=d.createElement('img');img.src=asset;img.alt='';img.width=2172;img.height=724;img.setAttribute('aria-hidden','true');
  const label=d.createElement('span');label.className='ql-sleep-approved-label';label.textContent='Illusztráció';label.setAttribute('aria-hidden','true');
  layer.append(img,label);hero.prepend(layer);
 }
 if(hero.dataset.qlSleepHero!=='ready')hero.dataset.qlSleepHero='ready';
 if(buddy&&buddy.parentNode!==layer)layer.append(buddy);
}
function schedule(){if(!frame)frame=w.requestAnimationFrame(sync)}
function start(){
 new MutationObserver(()=>{if(d.getElementById('hhSleepPage')!==watchedPage)schedule()}).observe(d.body,{childList:true,subtree:true});
 new MutationObserver(schedule).observe(root,{attributes:true,attributeFilter:['data-sho-quiet-luxury','data-sh9-golden-profile','data-hh-system-profile','data-ql-health-owner']});
 for(const event of ['healthhub:profile-changed','sh9:profilechange','pageshow'])w.addEventListener(event,schedule);
 d.addEventListener('healthhub:profile-changed',schedule);
 w.addEventListener('storage',e=>{if(e.key==='hh-profile')schedule()});
 const img=new Image();
 img.onload=()=>{loaded=img.naturalWidth===2172&&img.naturalHeight===724;schedule()};
 img.onerror=()=>{loaded=false;schedule()};
 img.src=asset;schedule();
}
if(d.readyState==='loading')d.addEventListener('DOMContentLoaded',start,{once:true});else start();
})(window,document);
