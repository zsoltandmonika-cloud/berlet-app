/* Opt-in global navigation for six dockless pages and two explicit module-specific layouts.
   Preserves existing native header and book modal controls. No data fetching. */
(function(w,d){
'use strict';
const root=d.documentElement,path=w.location.pathname.replace(/index\.html$/,'').replace(/\/$/,'');
const book=path==='/berlet-app/sh9/entertainment/book-studio';
const media=path==='/berlet-app/sh9/entertainment/media-center';
const housing=path==='/berlet-app/sh9/lifestyle/lakas-fizetnivalok',match=path==='/berlet-app/healthhub/guardian/smart-260-connect';
if(!book&&!media&&!housing&&!match&&!['/berlet-app/sh9/lifestyle/financial-center','/berlet-app/sh9/lifestyle/lena-capital','/berlet-app/sh9/lifestyle/smart-home','/berlet-app/sh9/lena-intelligence-center'].includes(path))return;
const base='/berlet-app/',hh=base+'healthhub/index.html',home=base+'sh9/';
const links=[
 ['home','Kezdőlap',home,'<path d="m3 11 9-8 9 8v10h-7v-7h-4v7H3z"/>'],
 ['ask','Kérdezd Lénát',hh+'?sh9nav=admin&sh9cfg=asklena','<path d="M20.5 11.3c0 4.5-3.7 8.2-8.2 8.2-1.5 0-3-.4-4.2-1.1L3 20l1.5-4.6A8.25 8.25 0 1 1 20.5 11.3Z"/><path d="M9 11h6"/>'],
 ['sc','SC',base+'staging/smart-connect/?view=connect','<path d="M22 16.92v3a2 2 0 0 1-2.18 2A19.79 19.79 0 0 1 11.19 18.85a19.5 19.5 0 0 1 6 6l1.27-1.24a2 2 0 0 1 2.81.7 12.84 12.84 0 0 0 6 6z"/>' ],
 ['notifications','Értesítések',home+'notification-center/','<path d="M6 17h12l-2-3V9a4 4 0 0 0-8 0v5zM10 20a2 2 0 0 0 4 0"/>'],
 ['admin','Admin',hh+'?sh9nav=admin','<circle cx="12" cy="12" r="3"/><path d="m9 2 1 3h4l1-3 3 2-1 3 3 2v3l-3 2 1 3-3 2-2-3h-3l-2 3-3-2 1-3-3-2V9l3-2-1-3z"/>']
];
// Use the same phone icon as the universal dock.
links[2][3]='<path d="M22 16.92v3a2 2 0 0 1-2.18 2A19.79 19.79 0 0 1 11.19 18.85a19.5 19.5 0 0 1-6-6A19.79 19.79 0 0 1 2.09 4.18 2 2 0 0 1 4.08 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.24a2 2 0 0 1 2.81.7 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"/>';
let dock=null;
function profile(){if(match){const p=new URLSearchParams(w.location.search).get('profile');if(p==='m'||p==='z')return p;const native=d.body.dataset.smartMatchProfile;if(native==='m'||native==='z')return native}try{const p=w.localStorage.getItem('hh-profile');return p==='m'||p==='z'?p:match?'m':'z'}catch(_){return match?'m':'z'}}
function english(){try{return w.localStorage.getItem('sh9-language-v1')==='en'}catch(_){return false}}
function blocked(){return (media&&!!d.fullscreenElement)||(book&&['reader','bsAdminView','odTitleEditor'].some(id=>{const el=d.getElementById(id);return el&&!el.hidden}))}
function paint(){
 if(!dock)return;
 dock.dataset.qlDockOwner=profile();
 const ask=dock.querySelector('[data-ql-dock-role="ask"]');
 const label=english()?'Ask Léna':'Kérdezd Lénát';
 if(ask.lastElementChild.textContent!==label)ask.lastElementChild.textContent=label;
 ask.setAttribute('aria-label',label);
 const bell=dock.querySelector('[data-ql-dock-role="notifications"]');
 const state=w.SHO_NOTIFICATION_CORE_V1?.state?.(profile());
 if(state){const count=Math.max(0,Number(state.unread)||0);bell.dataset.shoNotifyUnread=String(count);bell.dataset.shoNotifyCount=count>99?'99+':count?String(count):'';if(Number(state.attention)>0)bell.dataset.shoNotifyAttention='on';else delete bell.dataset.shoNotifyAttention;bell.setAttribute('aria-label',count?'Értesítések · '+count+' olvasatlan':'Értesítések')}
 else{delete bell.dataset.shoNotifyUnread;delete bell.dataset.shoNotifyCount;delete bell.dataset.shoNotifyAttention;bell.setAttribute('aria-label','Értesítések')}
}
function mount(){
 if(root.dataset.shoQuietLuxury!=='on'){
  dock?.remove();dock=null;delete d.body.dataset.qlExtraDock;return;
 }
 if(!dock){
  // Never create a competing nav if another canonical dock exists.
  if(d.querySelector('nav[data-ql-canonical-dock="on"]'))return;
  dock=d.createElement('nav');dock.dataset.qlStandaloneDock='on';dock.dataset.qlCanonicalDock='on';if(housing||match)dock.dataset.qlStandaloneScope=housing?'home-expenses':'smart-match';dock.setAttribute('aria-label','SHO Golden Standard navigáció');
  for(const [role,label,href,icon] of links){
   const a=d.createElement('a');a.href=href;a.dataset.qlDockRole=role;a.setAttribute('aria-label',label);
   a.innerHTML='<svg aria-hidden="true" focusable="false" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round">'+icon+'</svg><span>'+label+'</span>';
   if(role==='ask')a.addEventListener('click',e=>{const api=w.HH_CHATGPT_PROJECT_SHORTCUT_V712;if(api&&typeof api.openProject==='function'){e.preventDefault();api.openProject()}});
   if(role==='notifications')a.addEventListener('click',()=>w.SHO_NOTIFICATION_CORE_V1?.acknowledge?.(profile()));
   dock.appendChild(a);
  }
  d.body.appendChild(dock);
 }
 const hide=blocked();
 if(dock.hidden!==hide)dock.hidden=hide;
 if(hide)delete d.body.dataset.qlExtraDock;else d.body.dataset.qlExtraDock='on';
 paint();
}
function start(){mount();if(media)d.addEventListener('fullscreenchange',mount);if(match)new MutationObserver(mount).observe(d.body,{attributes:true,attributeFilter:['data-smart-match-profile']});new MutationObserver(mount).observe(root,{attributes:true,attributeFilter:['data-sho-quiet-luxury']});
 if(book){for(const id of ['reader','bsAdminView','odTitleEditor']){const el=d.getElementById(id);if(el)new MutationObserver(mount).observe(el,{attributes:true,attributeFilter:['hidden']})}}
 for(const e of ['pageshow','healthhub:profile-changed','hh-family-profile-changed','sh9:profilechange','sh9-language-change','sho:notifications-changed'])w.addEventListener(e,mount);
 w.addEventListener('storage',e=>{if(e.key==='hh-profile'||e.key==='sh9-language-v1'||e.key?.startsWith('sho-notification-v1:'))mount()});
}
if(d.readyState==='loading')d.addEventListener('DOMContentLoaded',start,{once:true});else start();
})(window,document);
