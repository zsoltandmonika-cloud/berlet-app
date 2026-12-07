/* Quiet Luxury special docks. Native module actions and selectors remain intact. */
(function(w,d){
'use strict';
const root=d.documentElement,icons={"home":"<svg viewBox=\"0 0 24 24\"><path d=\"m3 11 9-8 9 8v10h-7v-7h-4v7H3z\"/></svg><span>Kezdőlap</span>","ask":"<svg viewBox=\"0 0 24 24\"><path d=\"M20.5 11.3c0 4.5-3.7 8.2-8.2 8.2-1.5 0-3-.4-4.2-1.1L3 20l1.5-4.6A8.25 8.25 0 1 1 20.5 11.3Z\"/><path d=\"M9 11h6\"/></svg><span>Kérdezd Lénát</span>","sc":"<svg class=\"sho-sc-taskbar-icon\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"#66e9a4\" stroke-width=\"1.85\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\" focusable=\"false\"><path d=\"M22 16.92v3a2 2 0 0 1-2.18 2A19.79 19.79 0 0 1 11.19 18.85a19.5 19.5 0 0 1-6-6A19.79 19.79 0 0 1 2.09 4.18 2 2 0 0 1 4.08 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.24a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z\"/></svg><span style=\"color:#66e9a4\">SC</span>","notifications":"<svg viewBox=\"0 0 24 24\"><path d=\"M6 17h12l-2-3V9a4 4 0 0 0-8 0v5zM10 20a2 2 0 0 0 4 0\"/></svg><span>Értesítések</span>","admin":"<svg viewBox=\"0 0 24 24\"><circle cx=\"12\" cy=\"12\" r=\"3\"/><path d=\"m9 2 1 3h4l1-3 3 2-1 3 3 2v4l-3 1 1 3-3-2-2-3h-3l-2 3-3-2 1-3-3-2V9l3-2-1-3z\"/></svg><span>Admin</span>"},base='/berlet-app/',path=w.location.pathname.replace(/index\.html$/,'').replace(/\/$/,'');
const id=({'/berlet-app/sh9/shopping':'shopping','/berlet-app/sh9/lifestyle':'household','/berlet-app/sh9/smart-notes':'notes'})[path];if(!id)return;
let dock=null,native=null,frame=0,roles=[],observer=null;
const urls={home:base+'sh9/',ask:base+'healthhub/index.html?sh9nav=admin&sh9cfg=asklena',sc:base+'staging/smart-connect/?view=connect',notifications:base+'sh9/notification-center/',admin:base+'healthhub/index.html?sh9nav=admin'};
const words={hu:{home:'Kezdőlap',ask:'Kérdezd Lénát',sc:'SC',notifications:'Értesítések',admin:'Admin'},en:{home:'Home',ask:'Ask Léna',sc:'SC',notifications:'Notifications',admin:'Admin'}};
function read(key){try{return w.localStorage.getItem(key)}catch(_){return null}}
function profile(){const p=id==='notes'?root.dataset.notesProfile:null;return (p==='m'||p==='z')?p:read('hh-profile')==='m'?'m':'z'}
function state(p){const api=w.SHO_NOTIFICATION_CORE_V1;if(api?.state){try{return api.state(p)}catch(_){}}try{const arr=JSON.parse(read('sho-notification-v1:inbox:'+p)||'[]'),ack=Number(read('sho-notification-v1:last-open:'+p))||0;const unread=Array.isArray(arr)?arr.filter(x=>x&&typeof x==='object').slice(0,100).filter(x=>!x.readAt):[];return {unread:unread.length,attention:unread.filter(x=>x.createdAt>ack).length}}catch(_){return {unread:0,attention:0}}}
function paint(){
 if(!dock)return;
 const p=profile(),lang=read('sh9-language-v1')==='en'?'en':'hu';dock.dataset.qlDockOwner=p;
 for(const x of dock.children){const role=x.dataset.qlDockRole,word=words[lang][role],label=x.querySelector('span');if(label&&label.textContent!==word)label.textContent=word;x.setAttribute('aria-label',word)}
 const bell=dock.querySelector('[data-ql-dock-role="notifications"]'),s=state(p),n=Math.max(0,Number(s.unread)||0);bell.dataset.shoNotifyUnread=String(n);bell.dataset.shoNotifyCount=n>99?'99+':n?String(n):'';if(Number(s.attention)>0)bell.dataset.shoNotifyAttention='on';else delete bell.dataset.shoNotifyAttention;if(n)bell.setAttribute('aria-label',words[lang].notifications+' · '+n);
}
function restore(){dock?.remove();dock=null;if(native){delete native.dataset.qlSpecialNative;for(const x of roles)delete x.dataset.qlSpecialNativeRole}native=null;roles=[];delete root.dataset.qlSpecialDock}
function find(){
 if(id==='notes'){const f=d.querySelector('footer'),edit=d.getElementById('edit');return f&&edit&&edit.hidden?{node:f,items:[]}:null}
 const n=d.querySelector(id==='shopping'?'nav.bottomnav':'nav.dock');if(!n)return null;
 const a=Array.from(n.children);if(id==='shopping'){
 if(a.length!==5||!a[1].matches('a.ask-lena')||!a[2].matches('button[data-view="basket"]')||!a[3].matches('a'))return null;
 return {node:n,items:a,keep:[2,3]};
 }
 if(a.length!==4||!a[1].matches('button[onclick*="openLifestyleAskLena"]')||!a[2].matches('a[href*="/shopping/"]')||!a[3].matches('a[href*="financial-center"]'))return null;
 return {node:n,items:a,keep:[2,3]};
}
function activate(found){
 native=found.node;roles=found.items;
 const n=d.createElement('nav');n.className='ql-special-canonical';n.dataset.qlCanonicalDock='on';n.dataset.sh9GoldenBottomNav='on';n.setAttribute('aria-label','SHO Golden Standard navigáció');
 for(const role of Object.keys(icons)){
 const a=d.createElement('a');a.href=urls[role];a.dataset.qlDockRole=role;a.innerHTML=icons[role];if(role==='sc')a.dataset.shoSmartConnect='1';
 if(role==='home'&&roles[0])a.addEventListener('click',e=>{e.preventDefault();roles[0]?.click()});
 if(role==='ask')a.addEventListener('click',e=>{if(roles[1]){e.preventDefault();roles[1].click();return}const api=w.HH_CHATGPT_PROJECT_SHORTCUT_V712;if(api?.openProject){e.preventDefault();api.openProject()}});
 if(role==='notifications')a.addEventListener('click',()=>{try{w.SHO_NOTIFICATION_CORE_V1?.acknowledge(profile())}catch(_){}});
 n.append(a);
 }
 if(id!=='notes'){native.dataset.qlSpecialNative='on';roles.forEach((x,i)=>x.dataset.qlSpecialNativeRole=found.keep.includes(i)?'keep':'duplicate')}
 d.body.append(n);dock=n;root.dataset.qlSpecialDock=id;paint();
}
function sync(){frame=0;const enabled=root.dataset.shoQuietLuxury==='on'&&root.dataset.sh9Transit!=='on';const found=enabled?find():null;
 if(!found){if(dock||native)restore();return}
 if(dock&&(native!==found.node||!dock.isConnected||roles.length!==found.items.length||roles.some((x,i)=>x!==found.items[i])))restore();
 if(!dock)activate(found);else paint();
}
function schedule(){if(!frame)frame=w.requestAnimationFrame(sync)}
function start(){schedule();new MutationObserver(schedule).observe(root,{attributes:true,attributeFilter:['data-sho-quiet-luxury','data-sh9-transit','data-notes-profile','data-sh9-golden-profile']});
 observer=new MutationObserver(changes=>{if(changes.some(c=>c.type==='attributes'&&c.target.id==='edit'||c.type==='childList'&&Array.from(c.addedNodes).concat(Array.from(c.removedNodes)).some(x=>x.nodeType===1&&(x.matches?.('nav,footer')||x.querySelector?.('nav,footer')))))schedule()});observer.observe(d.body,{childList:true,subtree:true,attributes:true,attributeFilter:['hidden']});
 w.addEventListener('storage',e=>{if(e.key==='hh-profile'||e.key==='sh9-language-v1'||e.key?.startsWith('sho-notification-v1:'))schedule()});for(const e of ['pageshow','focus','sho:notifications-changed','healthhub:profile-changed','sh9-language-change'])w.addEventListener(e,schedule);d.addEventListener('healthhub:profile-changed',schedule);
}
if(d.readyState==='loading')d.addEventListener('DOMContentLoaded',start,{once:true});else start();
})(window,document);
