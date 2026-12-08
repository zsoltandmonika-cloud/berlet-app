/* Nutrition approved hero. Keep native Buddy live-region and mirror its real state; never derive health data from decorative artwork. */
(function(){
'use strict';
const root=document.documentElement;
function start(){
 const hero=document.getElementById('nutritionApprovedHero'),source=document.getElementById('hhBuddyMood');
 if(!hero||!source)return;
 const originalLabel=hero.getAttribute('aria-label')||'';
 const img=new Image(),buddy=document.createElement('span'),sample=document.createElement('span');
 img.id='qlNutriHeroArtV1';img.alt='';img.setAttribute('aria-hidden','true');img.width=1671;img.height=941;
 buddy.id='qlNutriBuddyV1';buddy.setAttribute('aria-hidden','true');
 sample.id='qlNutriHeroSampleV1';sample.textContent='Illusztráció';sample.setAttribute('aria-hidden','true');
 let loaded=false;
 function sync(){
  const enabled=loaded&&root.dataset.shoQuietLuxury==='on';
  if(enabled){root.dataset.qlNutriHero='ready';hero.setAttribute('aria-label','Táplálkozás – dekoratív borítókép, illusztrációs számokkal');buddy.dataset.face=source.dataset.face||'unknown';}
  else {delete root.dataset.qlNutriHero;hero.setAttribute('aria-label',originalLabel);}
 }
 img.onload=()=>{if(img.naturalWidth===1671&&img.naturalHeight===941){loaded=true;sync()}};
 img.onerror=()=>{loaded=false;sync()};
 hero.append(img,buddy,sample);
 new MutationObserver(sync).observe(source,{attributes:true,attributeFilter:['data-face']});
 new MutationObserver(sync).observe(root,{attributes:true,attributeFilter:['data-sho-quiet-luxury']});
 img.src='./sho-nutrition-hero-approved-v1.webp?v=1';
 sync();
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start,{once:true});else start();
})();