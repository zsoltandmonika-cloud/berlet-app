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
 if(root.dataset.shoQuietLuxury!=='on'||!hero||new URLSearchParams(location.search).get('hhpremium')==='0'||new URLSearchParams(location.search).get('hhhealthglass')==='0'){if(key||overlay||pending)clear();profileVisuals();return}
 const p=profile();
 if(key===p){profileVisuals();return;}
 clear();key=p;root.dataset.qlHealthOwner=p;profileVisuals();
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

/* Visual-only bindings for existing quick actions. Do not change their handlers. */
function profileVisuals(){
 const page=d.querySelector('#health.page.on'),enabled=root.dataset.shoQuietLuxury==='on'&&!!page&&!!root.dataset.qlHealthOwner;
 const oldBack=d.getElementById('hhQlProfileBackV5');
 if(!enabled){if(oldBack)oldBack.hidden=true;return}
 const grid=page.querySelector('.quick');if(!grid)return;
 for(const tile of grid.querySelectorAll(':scope > .q')){
  const label=(tile.textContent||'').toLocaleLowerCase('hu-HU').replace(/\s+/g,'');
  const key=tile.classList.contains('hhSJLaunch307')?'symptom':/leletek|medicalrecords|^records$/.test(label)?'records':/gyógyszer|medication/.test(label)?'meds':/áttekintés|overview/.test(label)?'overview':/mérések|measurements/.test(label)?'measurements':/eszközök|devices/.test(label)?'devices':/idővonal|timeline/.test(label)?'timeline':'';
  if(key&&tile.dataset.qlHealthTile!==key)tile.dataset.qlHealthTile=key;
 }
 const native=d.querySelector('#sh9GlobalNavV24 > [data-ql-dock-role="back"]');
 if(native){let back=oldBack;if(!back){back=d.createElement('button');back.id='hhQlProfileBackV5';back.type='button';back.textContent='← Vissza';back.addEventListener('click',e=>{e.preventDefault();e.stopPropagation();d.querySelector('#sh9GlobalNavV24 > [data-ql-dock-role="back"]')?.click()});}if(back.parentNode!==hero)hero.appendChild(back);back.hidden=false}else if(oldBack)oldBack.hidden=true;
}
function schedule(){if(!frame)frame=w.requestAnimationFrame(sync)}
function start(){
 schedule();
 new MutationObserver(schedule).observe(root,{attributes:true,attributeFilter:['data-sho-quiet-luxury','data-hh-health-profile','data-hh-profile','data-sh9-golden-profile']});
 new MutationObserver(records=>{if(d.querySelector('#health #heroH')!==hero||records.some(r=>r.target===d.getElementById('health')||r.target.closest?.('#health .quick')||r.target.closest?.('#sh9GlobalNavV24')||Array.from(r.addedNodes||[]).some(n=>n.nodeType===1&&(n.id==='sh9GlobalNavV24'||n.matches?.('.quick')))))schedule()}).observe(d.body,{childList:true,subtree:true,attributes:true,attributeFilter:['class','data-ql-dock-role']});
 d.addEventListener('healthhub:profile-changed',schedule);
 d.addEventListener('hh:profile-changed',schedule);
 w.addEventListener('sh9:profilechange',schedule);
 w.addEventListener('healthhub:profile-changed',schedule);
 w.addEventListener('storage',e=>{if(e.key==='hh-profile')schedule()});
 w.addEventListener('pageshow',schedule);
}
if(d.readyState==='loading')d.addEventListener('DOMContentLoaded',start,{once:true});else start();
})(window,document);
