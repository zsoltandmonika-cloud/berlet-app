/* Quiet Luxury opt-in Guardian dock. Original Back node remains intact. */
(function(w,d){
'use strict';
const root=d.documentElement,markup="<svg class=\"sho-sc-taskbar-icon\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"#66e9a4\" stroke-width=\"1.85\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\" focusable=\"false\"><path d=\"M22 16.92v3a2 2 0 0 1-2.18 2A19.79 19.79 0 0 1 11.19 18.85a19.5 19.5 0 0 1-6-6A19.79 19.79 0 0 1 2.09 4.18 2 2 0 0 1 4.08 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.24a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z\"/></svg><span style=\"color:#66e9a4\">SC</span>";
let original=null,sc=null,back=null;
function restore(){
 if(sc?.parentNode&&original)sc.replaceWith(original);
 back?.remove();original=null;sc=null;back=null;
}
function sync(){
 const enabled=root.dataset.shoQuietLuxury==='on'&&root.dataset.qlFamilyReady==='on'&&root.dataset.sh9Transit!=='on';
 if(!enabled){restore();return}
 const nav=d.getElementById('sh9GlobalNavV24'),hero=d.querySelector('.guardian-hero');
 if(!nav||!hero)return;
 if(sc?.parentNode===nav)return;
 if(sc)restore();
 const old=nav.querySelector('button[data-nav="Vissza"]');
 if(!old||nav.children.length!==5||nav.dataset.sh9GoldenBottomNav!=='on')return;
 original=old;
 sc=d.createElement('button');sc.type='button';sc.dataset.shoSmartConnect='1';
 sc.setAttribute('aria-label','Smart Connect megnyitása');sc.title='Smart Connect';
 sc.innerHTML=markup;
 sc.addEventListener('click',()=>w.location.assign('/berlet-app/staging/smart-connect/?view=connect'));
 old.replaceWith(sc);
 back=d.createElement('button');back.type='button';back.id='qlGuardianBack';back.textContent='‹';
 back.setAttribute('aria-label','Vissza az előző oldalra');back.title='Vissza';
 back.addEventListener('click',()=>original?.click());hero.prepend(back);
}
function start(){sync();new MutationObserver(sync).observe(root,{attributes:true,attributeFilter:['data-sho-quiet-luxury','data-ql-family-ready','data-sh9-transit']});new MutationObserver(sync).observe(d.body,{childList:true,subtree:true});}
if(d.readyState==='loading')d.addEventListener('DOMContentLoaded',start,{once:true});else start();
})(window,document);
