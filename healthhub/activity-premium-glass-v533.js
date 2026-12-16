/* HealthHub Activity Premium Glass v533: presentation-only adapter.
   No writes to Health Connect, Dropbox, Samsung, native Activity DOM or data.
   Old appearance: ?hhactivityglass=0
 */
(function(){
 'use strict';
 var p;
 try{p=new URLSearchParams(location.search)}catch(e){}
 if(p&&p.get('hhactivityglass')==='0')return;
 var root=document.documentElement;
 function updateProfile(){
   var isM=false;
   try{isM=localStorage.getItem('hh-profile')==='m'}catch(e){}
   root.setAttribute('data-hh-activity-profile',isM?'m':'z');
   var page=document.getElementById('hhActivityPage191');
   if(page&&page.getAttribute('data-hh-skin')==='lena-premium')
    page.setAttribute('data-hh-profile',isM?'monika':'zsolt');
 }
 // Léna Premium Skin Pack v1: lazy, visual-only enhancement. The existing
 // Activity Glass remains the fallback and hhactivityglass=0 still disables all.
 // Lazy, user-initiated Easter egg. No video download during Activity startup.
 var egg=null;
 function openFitnessEgg(trigger){
  if(egg)return;
  var modal=document.createElement('div'),video=document.createElement('video');
  var note=document.createElement('span'),closing=false,wasFullscreen=false;
  modal.className='rgFitnessEgg';
  modal.setAttribute('role','dialog');modal.setAttribute('aria-modal','true');
  modal.setAttribute('aria-label','Rebel Fitness meglepetésvideó');
  modal.tabIndex=-1;
  video.preload='none';video.playsInline=true;video.setAttribute('playsinline','');
  video.src=new URL('./assets/rebel-fitness-easter-egg.mp4?v=1',document.baseURI).href;
  note.className='rgEggNote';note.setAttribute('role','status');note.textContent='Videó betöltése…';
  modal.append(video,note);document.body.appendChild(modal);egg=modal;
  function close(){
   if(closing)return;closing=true;
   document.removeEventListener('keydown',key);
   document.removeEventListener('fullscreenchange',fullChanged);
   video.pause();video.removeAttribute('src');video.load();
   if(document.fullscreenElement===modal&&document.exitFullscreen){try{Promise.resolve(document.exitFullscreen()).catch(function(){})}catch(e){}}
   modal.remove();egg=null;
   if(trigger.isConnected)trigger.focus({preventScroll:true});
  }
  function key(e){if(e.key==='Escape'){e.preventDefault();close()}else if(e.key==='Tab'){e.preventDefault();modal.focus()}}
  function fullChanged(){if(document.fullscreenElement===modal)wasFullscreen=true;else if(wasFullscreen)close()}
  function failed(){if(closing)return;note.hidden=false;note.textContent='A videó nem indítható. Koppints a visszatéréshez.'}
  modal.addEventListener('click',close);
  video.addEventListener('playing',function(){note.hidden=true});
  video.addEventListener('ended',close,{once:true});video.addEventListener('error',failed,{once:true});
  document.addEventListener('keydown',key);document.addEventListener('fullscreenchange',fullChanged);
  modal.focus({preventScroll:true});
  try{var playback=video.play();if(playback&&playback.catch)playback.catch(failed)}catch(e){failed()}
  if(modal.requestFullscreen){try{Promise.resolve(modal.requestFullscreen()).catch(function(){})}catch(e){}}
 }
 document.addEventListener('click',function(e){
  var hit=e.target.closest&&e.target.closest('#hhActivityPage191.on[data-hh-skin="lena-premium"] .rgEasterTrigger');
  if(!hit)return;e.preventDefault();e.stopPropagation();openFitnessEgg(hit);
 });
 var lenaDisabled=!!(p&&p.get('hhlenaactivity')==='0');
 var lenaLoading=false,lenaReady=false;
 function enableLena(){
  var page=document.getElementById('hhActivityPage191');
  if(!page)return;
  page.setAttribute('data-hh-skin','lena-premium');
  root.setAttribute('data-hh-activity-lena-premium','on');
  root.setAttribute('data-hh-activity-lena-build','v1');
  updateProfile();
 }
 function loadLena(){
  if(lenaDisabled||root.getAttribute('data-hh-activity-glass')!=='on')return;
  var page=document.getElementById('hhActivityPage191');
  if(!page||!page.classList.contains('on'))return;
  if(lenaReady){enableLena();return}
  if(lenaLoading)return;
  lenaLoading=true;
  // Do not download optional styling when Home or any other module is open.
  var files=[
   './skins/lena-premium-v1.css?v=1',
   './skins/activity-lena-premium-v1.css?v=1',
   './skins/activity-lena-benchmark-v2.css?v=21-fitness-easter-egg'
  ];
  Promise.all(files.map(function(src){
   return new Promise(function(resolve,reject){
    var skin=document.createElement('link');
    skin.rel='stylesheet';skin.href=src;
    skin.addEventListener('load',resolve,{once:true});
    skin.addEventListener('error',function(){reject(new Error('Unable to load '+src))},{once:true});
    document.head.appendChild(skin);
   });
  })).then(function(){lenaReady=true;enableLena()}).catch(function(err){
   console.warn('Léna Premium Activity optional skin unavailable; retaining existing Activity Glass.',err);
  }).finally(function(){lenaLoading=false});
 }
 // The established Activity open hook gives CSS an Activity-only loading gate.
 var nativeOpen=window.hhOpenActivity;
 if(typeof nativeOpen==='function'&&!nativeOpen.__lenaPremiumV1){
  var openWithSkin=function(){
   var result=nativeOpen.apply(this,arguments);
   loadLena();
   return result;
  };
  openWithSkin.__lenaPremiumV1=true;
  window.hhOpenActivity=openWithSkin;
 }
 var link=document.createElement('link');
 link.rel='stylesheet';link.href='./activity-premium-glass-v533.css?v=533.5-hhsp1-activity-loading';
 link.addEventListener('load',function(){
  updateProfile();
  root.setAttribute('data-hh-activity-glass','on');
  root.dataset.hhActivityPremiumBuild='v533';
  loadLena();
 },{once:true});
 link.addEventListener('error',function(){
  console.warn('Activity Premium Glass unavailable, retaining native Activity layout.');
 },{once:true});
 document.head.appendChild(link);
 window.addEventListener('healthhub:profile-changed',updateProfile);
 window.addEventListener('storage',function(e){if(e.key==='hh-profile')updateProfile()});
})();
