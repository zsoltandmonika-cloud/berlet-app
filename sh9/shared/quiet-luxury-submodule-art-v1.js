/* Quiet Luxury submodule artwork; strict route allowlist. Preserve native DOM and controls. */
(function(w,d){
'use strict';
const root=d.documentElement,configs={"my-trips":{"file":"sh9/smart-travel/my-trips/index.html","selector":".mt-hero","mode":"overlay"},"book-studio":{"file":"sh9/entertainment/book-studio/index.html","selector":".bshelf-appbar","mode":"header"},"culture":{"file":"sh9/entertainment/kultura/index.html","selector":".hero","mode":"background"},"events":{"file":"sh9/entertainment/rendezvenyek/index.html","selector":".hero","mode":"background"},"financial-center":{"file":"sh9/lifestyle/financial-center/index.html","selector":"main>.head","mode":"header"},"home-expenses":{"file":"sh9/lifestyle/lakas-fizetnivalok/index.html","selector":".pixel-hero","mode":"accent"},"capital":{"file":"sh9/lifestyle/lena-capital/index.html","selector":".hero.glass","mode":"background"},"family-tasks":{"file":"sh9/family-hub/index.html","selector":".fh-hero","mode":"accent"}},path=w.location.pathname.replace(/index\.html$/,'').replace(/\/$/,'');
const id=Object.keys(configs).find(k=>path==='/berlet-app/'+configs[k].file.replace(/\/index\.html$/,''));if(!id)return;const rule=configs[id];
let hero=null,layer=null,owner='',pending='',generation=0,frame=0;
function profile(){const selected=id==='my-trips'?root.dataset.mtProfile:id==='family-tasks'?root.dataset.fhProfile:null;if(selected==='m'||selected==='z')return selected;try{const p=w.localStorage.getItem('hh-profile');if(p==='m'||p==='z')return p}catch(_){}return root.dataset.sh9GoldenProfile==='m'||root.dataset.lpvOwner==='m'?'m':'z'}
function reset(){generation++;layer?.remove();layer=null;owner='';pending='';delete root.dataset.qlSubmodule;delete root.dataset.qlSubmoduleOwner;delete root.dataset.qlSubmoduleArt}
function sync(){frame=0;const h=d.querySelector(rule.selector);if(h!==hero){reset();hero=h}if(root.dataset.shoQuietLuxury!=='on'||!hero){if(owner||pending||layer)reset();return}
const p=profile();if(owner===p||pending===p)return;reset();pending=p;const token=generation,img=new w.Image();
img.alt='';img.setAttribute('aria-hidden','true');img.width=1920;img.height=1080;img.className='ql-submodule-art';
img.onload=()=>{if(token!==generation||pending!==p||root.dataset.shoQuietLuxury!=='on'||profile()!==p||!hero?.isConnected)return;pending='';if(img.naturalWidth!==1920||img.naturalHeight!==1080){root.dataset.qlSubmoduleArt='fallback';return}hero.prepend(img);layer=img;owner=p;root.dataset.qlSubmodule=id;root.dataset.qlSubmoduleOwner=p;root.dataset.qlSubmoduleArt='on'};
img.onerror=()=>{if(token===generation){pending='';root.dataset.qlSubmoduleArt='fallback'}};
img.src='/berlet-app/sh9/shared/quiet-luxury-v2/heroes/'+id+'-'+p+'.svg';
}
function schedule(){if(!frame)frame=w.requestAnimationFrame(sync)}
function start(){schedule();new MutationObserver(schedule).observe(root,{attributes:true,attributeFilter:['data-sho-quiet-luxury','data-sh9-golden-profile','data-lpv-owner','data-hh-profile','data-mt-profile','data-fh-profile']});new MutationObserver(()=>{if(d.querySelector(rule.selector)!==hero)schedule()}).observe(d.body,{childList:true,subtree:true});w.addEventListener('healthhub:profile-changed',schedule);d.addEventListener('healthhub:profile-changed',schedule);w.addEventListener('storage',e=>{if(e.key==='hh-profile')schedule()});w.addEventListener('pageshow',schedule)}
if(d.readyState==='loading')d.addEventListener('DOMContentLoaded',start,{once:true});else start();
})(window,document);
