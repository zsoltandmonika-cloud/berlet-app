/* Nutrition approved hero. Move the original live RAG Buddy, never clone its state. */
(function(){
'use strict';
const root=document.documentElement;
function start(){
 const hero=document.getElementById('nutritionApprovedHero'),source=document.getElementById('hhBuddyMood');
 if(!hero||!source||!source.parentNode)return;
 const originalLabel=hero.getAttribute('aria-label'),originalRole=hero.getAttribute('role');
 const home=document.createComment('Original Nutrition RAG Buddy location');
 source.parentNode.insertBefore(home,source);
 const img=new Image(),sample=document.createElement('span');
 img.id='qlNutriHeroArtV1';img.alt='';img.setAttribute('aria-hidden','true');img.width=1671;img.height=941;
 sample.id='qlNutriHeroSampleV1';sample.textContent='Illusztráció';sample.setAttribute('aria-hidden','true');
 let loaded=false;
 function restoreAttr(name,value){if(value===null)hero.removeAttribute(name);else hero.setAttribute(name,value)}
 function sync(){
  const enabled=loaded&&root.dataset.shoQuietLuxury==='on';
  if(enabled){
   root.dataset.qlNutriHero='ready';
   hero.setAttribute('role','group');
   hero.setAttribute('aria-label','Táplálkozás – dekoratív borítókép és élő Buddy állapot');
   if(source.parentNode!==hero)hero.append(source);
  }else{
   if(home.parentNode&&source.parentNode!==home.parentNode)home.parentNode.insertBefore(source,home.nextSibling);
   delete root.dataset.qlNutriHero;
   restoreAttr('role',originalRole);restoreAttr('aria-label',originalLabel);
  }
 }
 img.onload=()=>{loaded=img.naturalWidth===1671&&img.naturalHeight===941;sync()};
 img.onerror=()=>{loaded=false;sync()};
 hero.append(img,sample);
 new MutationObserver(sync).observe(root,{attributes:true,attributeFilter:['data-sho-quiet-luxury']});
 img.src='./sho-nutrition-hero-approved-v1.webp?v=1';
 sync();
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start,{once:true});else start();
})();
