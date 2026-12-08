/* Quiet Luxury HealthHub landing only. Never change approved legacy image or profile handlers. */
(function(w,d){
'use strict';
const root=d.documentElement;
root.dataset.shoThemeScope="health";
try{const q=new URLSearchParams(location.search);if(q.get("hhpremium")!=="0"&&q.get("hhhealthglass")!=="0"&&!q.has("shoTheme")&&!localStorage.getItem("sho-quiet-luxury-theme-v1"))root.dataset.shoQuietLuxury="on"}catch(_){}
const assets={m:'./assets/quiet-luxury/health-hero-rose-gold.webp',z:'./assets/quiet-luxury/health-hero-platinum-silver.webp'};
let hero=null,overlay=null,pending=null,key='',generation=0,frame=0;
function profile(){
 try{const saved=w.localStorage.getItem('hh-profile');if(saved==='m'||saved==='z')return saved}catch(_){}
 const p=root.dataset.hhHealthProfile||root.dataset.hhProfile||root.dataset.sh9GoldenProfile;
 if(p==='m'||p==='monika')return 'm';if(p==='z'||p==='zsolt')return 'z';
 try{return w.localStorage.getItem('hh-profile')==='m'?'m':'z'}catch(_){return 'z'}
}
function clear(){
 generation++;pending=null;overlay?.remove();overlay=null;key='';
 delete root.dataset.qlHealthHero;delete root.dataset.qlHealthOwner;
}
function sync(){
 frame=0;
 const next=d.querySelector('#health #heroH');
 if(next!==hero){clear();hero=next}
 if(root.dataset.shoQuietLuxury!=='on'||!hero||new URLSearchParams(location.search).get('hhpremium')==='0'||new URLSearchParams(location.search).get('hhhealthglass')==='0'){if(key||overlay||pending)clear();return}
 const p=profile();
 if(key===p)return;
 clear();key=p;root.dataset.qlHealthOwner=p;
 const token=generation,img=new w.Image();
 pending=img;
 img.className='ql-health-hero-art';img.alt='';img.setAttribute('aria-hidden','true');img.width=1672;img.height=941;
 img.onload=()=>{
  if(token!==generation||pending!==img||root.dataset.shoQuietLuxury!=='on'||profile()!==p||!hero?.isConnected)return;
  pending=null;
  if(img.naturalWidth!==1672||img.naturalHeight!==941){root.dataset.qlHealthHero='fallback';return}
  hero.append(img);overlay=img;root.dataset.qlHealthHero=p;
 };
 img.onerror=()=>{if(token===generation&&pending===img){pending=null;root.dataset.qlHealthHero='fallback'}};
 root.dataset.qlHealthHero='loading';img.src=assets[p];
}
function schedule(){if(!frame)frame=w.requestAnimationFrame(sync)}
function start(){
 schedule();
 new MutationObserver(schedule).observe(root,{attributes:true,attributeFilter:['data-sho-quiet-luxury','data-hh-health-profile','data-hh-profile','data-sh9-golden-profile']});
 new MutationObserver(()=>{if(d.querySelector('#health #heroH')!==hero)schedule()}).observe(d.body,{childList:true,subtree:true});
 d.addEventListener('healthhub:profile-changed',schedule);
 d.addEventListener('hh:profile-changed',schedule);
 w.addEventListener('sh9:profilechange',schedule);
 w.addEventListener('healthhub:profile-changed',schedule);
 w.addEventListener('storage',e=>{if(e.key==='hh-profile')schedule()});
 w.addEventListener('pageshow',schedule);
}
if(d.readyState==='loading')d.addEventListener('DOMContentLoaded',start,{once:true});else start();
})(window,document);
