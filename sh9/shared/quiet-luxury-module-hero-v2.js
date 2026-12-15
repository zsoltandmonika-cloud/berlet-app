/* Shared opt-in decorative module layer. Original nodes, image sources and actions stay intact. */
(function(w,d){
'use strict';
const root=d.documentElement,configs={"travel":{"hero":".st-hero","target":"#stHeroImage","w":1402,"h":1122,"label":"Smart Travel","title":[65,435]},"shopping":{"hero":".hero","target":".hero-image","w":941,"h":304,"label":null,"title":null},"household":{"hero":".hero","target":null,"w":1920,"h":1080,"label":null,"title":null},"wallet":{"hero":".sv-hero","target":".sv-hero-picture","w":1200,"h":675,"label":"Digitális tárca","title":[65,265]}};
let hero=null,target=null,layer=null,pending=null,owner='',generation=0,frame=0,resize=null,copyObserver=null;
function profile(){try{const p=w.localStorage.getItem('hh-profile');if(p==='m'||p==='z')return p}catch(_){}return root.dataset.sh9GoldenProfile==='m'||root.dataset.lpvOwner==='m'?'m':'z'}
function reset(){generation++;pending=null;layer?.remove();layer=null;owner='';resize?.disconnect();resize=null;copyObserver?.disconnect();copyObserver=null;delete root.dataset.qlModuleArt;delete root.dataset.qlModuleOwner}
function position(){
 if(!layer||!hero||!target)return;
 const a=hero.getBoundingClientRect(),b=target.getBoundingClientRect();
 const sx=hero.offsetWidth?a.width/hero.offsetWidth:1,sy=hero.offsetHeight?a.height/hero.offsetHeight:1;
 if(!sx||!sy||!b.width||!b.height){layer.hidden=true;return}
 layer.hidden=false;
 Object.assign(layer.style,{left:((b.left-a.left)/sx-hero.clientLeft+hero.scrollLeft)+'px',top:((b.top-a.top)/sy-hero.clientTop+hero.scrollTop)+'px',width:(b.width/sx)+'px',height:(b.height/sy)+'px'});
}
function sync(){
 frame=0;const id=d.body?.classList.contains('sho-responsive-household')?'household':d.body?.dataset.lpModule,c=configs[id],h=c?d.querySelector(c.hero):null,t=h?(c.target?h.querySelector(c.target):h):null;
 if(h!==hero||t!==target){reset();hero=h;target=t}
 if(root.dataset.shoQuietLuxury!=='on'||!hero||!target){if(owner||pending||layer)reset();return}
 const p=profile();if(owner===p){position();return}reset();owner=p;const token=generation,img=new w.Image();pending=img;
 img.alt='';img.width=c.w;img.height=c.h;img.onload=()=>{
 if(token!==generation||pending!==img||root.dataset.shoQuietLuxury!=='on'||profile()!==p||!hero?.isConnected||!target?.isConnected)return;
 pending=null;if(img.naturalWidth!==c.w||img.naturalHeight!==c.h){root.dataset.qlModuleArt='fallback';return}
 const el=d.createElement('div');el.className='ql-module-art';el.setAttribute('aria-hidden','true');el.append(img);
 if(c.label){const label=d.createElement('span');label.className='ql-module-title';const nativeTitle=id==='wallet'?hero.querySelector('.sv-hero-copy h1'):null;const refreshTitle=()=>{const value=nativeTitle?.textContent?.trim()||c.label;if(label.textContent!==value)label.textContent=value};refreshTitle();label.style.left=(c.title[0]/c.w*100)+'%';label.style.top=(c.title[1]/c.h*100)+'%';el.append(label);if(nativeTitle){copyObserver=new MutationObserver(refreshTitle);copyObserver.observe(nativeTitle,{childList:true,subtree:true,characterData:true})}}
 hero.prepend(el);layer=el;root.dataset.qlModuleArt=id;root.dataset.qlModuleOwner=p;position();
 if(typeof w.ResizeObserver==='function'){resize=new w.ResizeObserver(position);resize.observe(hero);if(target!==hero)resize.observe(target)}
 };
 img.onerror=()=>{if(token===generation&&pending===img){pending=null;root.dataset.qlModuleArt='fallback'}};
 root.dataset.qlModuleArt='loading';img.src='../shared/quiet-luxury-v2/heroes/'+id+'-native-'+p+'.svg'+(id==='shopping'&&p==='m'?'?v=24c22b7b':'');
}
function schedule(){if(!frame)frame=w.requestAnimationFrame(sync)}
function start(){schedule();new MutationObserver(schedule).observe(root,{attributes:true,attributeFilter:['data-sho-quiet-luxury','data-sh9-golden-profile','data-lpv-owner','data-hh-profile']});w.addEventListener('healthhub:profile-changed',schedule);d.addEventListener('healthhub:profile-changed',schedule);w.addEventListener('storage',e=>{if(e.key==='hh-profile')schedule()});w.addEventListener('pageshow',schedule);w.addEventListener('resize',schedule)}
if(d.readyState==='loading')d.addEventListener('DOMContentLoaded',start,{once:true});else start();
})(window,document);
