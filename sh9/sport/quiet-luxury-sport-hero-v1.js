/* Sport Central: decorative candidate artwork only, original menu and iframe untouched. */
(function(w,d){
'use strict';
const root=d.documentElement;
let owner='',hero=null,layer=null,pending=null,generation=0;
function selected(){try{const p=w.localStorage.getItem('hh-profile');if(p==='m'||p==='z')return p}catch(_){}return root.dataset.sh9GoldenProfile==='m'||root.dataset.lpvOwner==='m'?'m':'z'}
function reset(){generation++;pending=null;layer?.remove();layer=null;owner='';delete root.dataset.qlSportArt}
function sync(){
 const h=d.querySelector('body[data-lp-module="sport"] .sport-hero');
 if(h!==hero){reset();hero=h}
 if(root.dataset.shoQuietLuxury!=='on'||!hero){if(owner||layer||pending)reset();return}
 const p=selected();if(owner===p)return;reset();owner=p;
 const img=new w.Image(),ticket=generation;pending=img;
 img.alt='';img.width=1920;img.height=1080;
 img.onload=()=>{
  if(ticket!==generation||pending!==img||root.dataset.shoQuietLuxury!=='on'||selected()!==p||!hero?.isConnected)return;
  pending=null;if(img.naturalWidth!==1920||img.naturalHeight!==1080){root.dataset.qlSportArt='fallback';return}
  const a=d.createElement('div'),label=d.createElement('span');a.className='ql-sport-art';a.setAttribute('aria-hidden','true');label.textContent='Sport Central';a.append(img,label);
  const menu=hero.querySelector('.sport-menu');if(!menu){root.dataset.qlSportArt='fallback';return}
  hero.insertBefore(a,menu);layer=a;root.dataset.qlSportArt=p;
 };
 img.onerror=()=>{if(ticket===generation&&pending===img){pending=null;root.dataset.qlSportArt='fallback'}};
 root.dataset.qlSportArt='loading';img.src='../shared/quiet-luxury-v2/heroes/sport-'+p+'.svg';
}
function start(){sync();new MutationObserver(sync).observe(root,{attributes:true,attributeFilter:['data-sho-quiet-luxury','data-sh9-golden-profile','data-lpv-owner','data-hh-profile']});w.addEventListener('healthhub:profile-changed',sync);d.addEventListener('healthhub:profile-changed',sync);w.addEventListener('storage',e=>{if(e.key==='hh-profile')sync()});w.addEventListener('pageshow',sync)}
if(d.readyState==='loading')d.addEventListener('DOMContentLoaded',start,{once:true});else start();
})(window,document);
