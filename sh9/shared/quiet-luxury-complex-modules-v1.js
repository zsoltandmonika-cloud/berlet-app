/* Conservative complex module theme. No native image or control replacement. */
(function(w,d){
'use strict';
const root=d.documentElement,rules={"entertainment":{"selector":".hero","kind":"frame"},"nutrition":{"selector":"#nutritionApprovedHero","kind":"art"},"activity":{"selector":"#hhActivityPage191 .a191Hero","kind":"frame"},"sleep":{"selector":"#hhSleepPage .hhSleepDoctorHero","kind":"frame"},"notes":{"selector":"main>header","kind":"frame"}},path=w.location.pathname;
const id=path.includes('/activity-one/')?'activity':path.includes('/sleep-one/')?'sleep':path.includes('/smart-notes/')?'notes':path.includes('/nutrition/')?'nutrition':path.includes('/entertainment/')?'entertainment':null;
if(!id)return;const rule=rules[id];
let hero=null,owner='',pending=null,layer=null,generation=0,frame=0;
function profile(){
 const note=id==='notes'?root.dataset.notesProfile:null,nutrition=id==='nutrition'?root.dataset.profile:null;
 for(const p of [note,nutrition]){if(p==='m'||p==='monika')return 'm';if(p==='z'||p==='zsolt')return 'z'}
 try{const p=w.localStorage.getItem('hh-profile');if(p==='m'||p==='z')return p}catch(_){}
 return root.dataset.sh9GoldenProfile==='m'||root.dataset.lpvOwner==='m'?'m':'z';
}
function reset(){generation++;pending=null;layer?.remove();layer=null;owner='';delete root.dataset.qlComplex;delete root.dataset.qlComplexOwner;delete root.dataset.qlComplexArt}
function sync(){
 frame=0;const h=d.querySelector(rule.selector);
 if(h!==hero){reset();hero=h}
 if(root.dataset.shoQuietLuxury!=='on'||!hero){if(owner||pending||layer)reset();return}
 const p=profile();if(owner===p)return;reset();owner=p;root.dataset.qlComplex=id;root.dataset.qlComplexOwner=p;
 if(rule.kind!=='art')return;
 const img=new w.Image(),token=generation;pending=img;
 img.alt='';img.width=1920;img.height=1080;
 img.onload=()=>{
 if(token!==generation||pending!==img||root.dataset.shoQuietLuxury!=='on'||profile()!==p||!hero?.isConnected)return;
 pending=null;if(img.naturalWidth!==1920||img.naturalHeight!==1080){root.dataset.qlComplexArt='fallback';return}
 const a=d.createElement('div'),label=d.createElement('span');a.className='ql-complex-art';a.setAttribute('aria-hidden','true');label.textContent='Nutrition';a.append(img,label);hero.prepend(a);layer=a;root.dataset.qlComplexArt=p;
 };
 img.onerror=()=>{if(token===generation&&pending===img){pending=null;root.dataset.qlComplexArt='fallback'}};
 root.dataset.qlComplexArt='loading';img.src='/berlet-app/sh9/shared/quiet-luxury-v2/heroes/nutrition-'+p+'.svg';
}
function schedule(){if(!frame)frame=w.requestAnimationFrame(sync)}
function start(){
 schedule();new MutationObserver(schedule).observe(root,{attributes:true,attributeFilter:['data-sho-quiet-luxury','data-notes-profile','data-profile','data-sh9-golden-profile','data-lpv-owner','data-hh-profile']});
 new MutationObserver(()=>{if(d.querySelector(rule.selector)!==hero||(profile()!==owner&&root.dataset.shoQuietLuxury==='on'&&hero))schedule()}).observe(d.body,{childList:true,subtree:true,attributes:true,attributeFilter:['data-profile','data-hh-profile','class']});
 d.addEventListener('healthhub:profile-changed',schedule);w.addEventListener('healthhub:profile-changed',schedule);w.addEventListener('storage',e=>{if(e.key==='hh-profile')schedule()});w.addEventListener('pageshow',schedule);
}
if(d.readyState==='loading')d.addEventListener('DOMContentLoaded',start,{once:true});else start();
})(window,document);
