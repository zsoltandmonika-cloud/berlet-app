/* Opt-in canonical dock. Original Back stays inside its native nav, preserving IDs and delegation. */
(function(w,d){
'use strict';
const root=d.documentElement,markup="<svg class=\"sho-sc-taskbar-icon\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"#66e9a4\" stroke-width=\"1.85\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\" focusable=\"false\"><path d=\"M22 16.92v3a2 2 0 0 1-2.18 2A19.79 19.79 0 0 1 11.19 18.85a19.5 19.5 0 0 1-6-6A19.79 19.79 0 0 1 2.09 4.18 2 2 0 0 1 4.08 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.24a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z\"/></svg><span style=\"color:#66e9a4\">SC</span>",path=w.location.pathname.replace(/index\.html$/,'').replace(/\/$/,'');
const routes={
'/berlet-app/healthhub/digital-health':'#sh9GlobalNavV24[data-sh9-golden-bottom-nav="on"]',
"/berlet-app/sh9/entertainment/kultura":"nav.sh9-golden-fallback-v924[data-sh9-golden-bottom-nav=\"on\"]",
"/berlet-app/sh9/entertainment/rendezvenyek":"nav.sh9-golden-fallback-v924[data-sh9-golden-bottom-nav=\"on\"]",
"/berlet-app/sh9/smart-travel/my-trips":"nav.mt-nav[data-sh9-golden-bottom-nav=\"on\"]",
"/berlet-app/sh9/smart-travel/public-transport":"nav.nav[data-sh9-golden-bottom-nav=\"on\"]",
"/berlet-app/sh9/smart-travel/public-transport/smart-trip":"nav.st22-nav[data-sh9-golden-bottom-nav=\"on\"]",
"/berlet-app/sh9/smart-travel/public-transport/bkk":"nav.nav[data-sh9-golden-bottom-nav=\"on\"]",
"/berlet-app/sh9/smart-travel/public-transport/bkk/grand-concept":"nav.bottom[data-sh9-golden-bottom-nav=\"on\"]",
"/berlet-app/sh9/smart-travel/taxi":"nav.sh9-golden-fallback-v924[data-sh9-golden-bottom-nav=\"on\"]",
"/berlet-app/sh9/family-hub":"nav.fh-standard-nav[data-sh9-golden-bottom-nav=\"on\"]",
"/berlet-app/sh9/notification-center":"nav.nav[data-sh9-golden-bottom-nav=\"on\"]",
"/berlet-app/staging/smart-connect":"nav.sh9-golden-fallback-v924[data-sh9-golden-bottom-nav=\"on\"]",
'/berlet-app/sh9':'nav.nav[data-sh9-golden-bottom-nav="on"]',
'/berlet-app/sh9/smart-travel':'nav.st-nav[data-sh9-golden-bottom-nav="on"]',
'/berlet-app/sh9/wallet':'nav.sv-bottom[data-sh9-golden-bottom-nav="on"]',
'/berlet-app/sh9/entertainment':'nav.sh9-golden-fallback-v924[data-sh9-golden-bottom-nav="on"]',
'/berlet-app/sh9/sport':'nav.sh9-golden-fallback-v924[data-sh9-golden-bottom-nav="on"]',
'/berlet-app/healthhub/nutrition':'#sh9GlobalNavV24[data-sh9-golden-bottom-nav="on"]',
'/berlet-app/healthhub/activity-one':'#activityGoldenBottom',
'/berlet-app/healthhub/sleep-one':'#sleepGoldenBottom',
'/berlet-app/healthhub':'#sh9GlobalNavV24[data-sh9-golden-bottom-nav="on"]',
'/berlet-app/healthhub/guardian':'#sh9GlobalNavV24[data-sh9-golden-bottom-nav="on"]'
};
if(!routes[path])return;
let nav=null,sc=null,frame=0;
const items=n=>Array.from(n.children).filter(x=>x.matches('a,button'));
function role(x){
 if(x.dataset.shoSmartConnect==='1')return 'sc';
 const s=[x.id,x.dataset.nav,x.dataset.sh9BottomRole,x.getAttribute('aria-label'),x.textContent].filter(Boolean).join(' ').toLowerCase();
 if(/vissza|\bback\b|oneback|svback|ncback/.test(s))return 'back';
 if(/kezdőlap|\bhome\b|onehome/.test(s))return 'home';
 if(/kérdezd lénát|ask léna|\bask\b|oneask/.test(s))return 'ask';
 if(/értesítés|notifications|alerts/.test(s))return 'notifications';
 if(/admin/.test(s))return 'admin';
 return '';
}
function set(e,k,v){if(e.dataset[k]!==v)e.dataset[k]=v}
function restore(){
 sc?.remove();sc=null;
 if(nav){delete nav.dataset.qlCanonicalDock;delete nav.dataset.qlDockOwner;for(const x of items(nav))delete x.dataset.qlDockRole}
 nav=null;
}
function profile(){if(path.endsWith('/digital-health')&&['m','z'].includes(root.dataset.hhDigitalDockProfile))return root.dataset.hhDigitalDockProfile;try{const p=w.localStorage.getItem('hh-profile');if(p==='m'||p==='z')return p}catch(_){}return root.dataset.sh9GoldenProfile==='m'?'m':'z'}
function sync(){
 frame=0;
 const n=d.querySelector(routes[path]),enabled=root.dataset.shoQuietLuxury==='on'&&root.dataset.sh9Transit!=='on';
 if(!enabled||!n||n.hidden){if(nav)restore();return}
 if(n!==nav){if(nav)restore();nav=n}
 const native=items(nav).filter(x=>x!==sc),r=native.map(role).join(',');
 const already=r==='home,ask,sc,notifications,admin',back=r==='home,ask,back,notifications,admin';
 if(!already&&!back){restore();return}
 // Guardian retains its existing dedicated adapter and separate hero Back.
 if(path.endsWith('/guardian')&&!already){restore();return}
 if(already&&sc){sc.remove();sc=null}
 if(back&&!sc){sc=d.createElement('button');sc.type='button';sc.dataset.shoSmartConnect='1';sc.setAttribute('aria-label','Smart Connect megnyitása');sc.title='Smart Connect';sc.innerHTML=markup;sc.addEventListener('click',()=>w.location.assign('/berlet-app/staging/smart-connect/?view=connect'));nav.insertBefore(sc,native[2])}
 if(back&&sc?.parentNode!==nav){restore();return}
 set(nav,'qlCanonicalDock','on');set(nav,'qlDockOwner',profile());
 for(const x of items(nav))set(x,'qlDockRole',role(x));
}
function schedule(){if(!frame)frame=w.requestAnimationFrame(sync)}
function start(){if(w.location.pathname.startsWith('/berlet-app/sh9/'))void import('/berlet-app/sh9/shared/budy-mail-entry-v1.mjs?v=1').then(m=>m.bootBudyEntry()).catch(()=>{});schedule();new MutationObserver(schedule).observe(root,{attributes:true,attributeFilter:['data-sho-quiet-luxury','data-sh9-transit','data-sh9-golden-profile','data-ql-family-ready','data-hh-digital-dock-profile']});new MutationObserver(changes=>{if(changes.some(c=>c.type==='attributes'||Array.from(c.addedNodes).concat(Array.from(c.removedNodes)).some(x=>x.nodeType===1&&(x.matches?.('nav,a,button')||x.querySelector?.('nav')))))schedule()}).observe(d.body,{subtree:true,childList:true,attributes:true,attributeFilter:['hidden','data-sh9-golden-bottom-nav','data-nav']});w.addEventListener('storage',e=>{if(e.key==='hh-profile')schedule()});w.addEventListener('healthhub:profile-changed',schedule);w.addEventListener('pageshow',schedule)}
if(d.readyState==='loading')d.addEventListener('DOMContentLoaded',start,{once:true});else start();
})(window,document);
