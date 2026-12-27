/* Ask Léna 2: local, profile-specific search ambience. No AI or backend calls. */
(function(){
 "use strict";
 if(window.shoLenaSearchSound)return;
 const button=document.getElementById("lenaSearchSound");
 if(!button)return;
 const audio=new Audio();
 audio.preload="none";audio.loop=true;audio.volume=0;
 const source=new URL("Léna 2 quiet search music.mp3",document.baseURI).href;
 const level=.10;
 const prefs={m:true,z:true};
 let searching=false,serial=0,fadeTimer=0,playing=false,profile=visibleProfile();
 function visibleProfile(){
  try{return /^#[mz]$/.test(location.hash)?location.hash.slice(1):localStorage.getItem("hh-profile")==="m"?"m":"z"}catch(_){return "z"}
 }
 function key(p){return "sho-lena-search-music-v1:"+p}
 function read(p){try{const v=localStorage.getItem(key(p));if(v!==null)prefs[p]=v!=="off"}catch(_){}return prefs[p]}
 function update(){
  const enabled=read(profile);
  button.setAttribute("aria-pressed",String(enabled));
  button.setAttribute("aria-label",enabled?"Keresési háttérzene kikapcsolása":"Keresési háttérzene bekapcsolása");
  button.title=button.getAttribute("aria-label");
 }
 function fade(to,ms,done){
  clearInterval(fadeTimer);fadeTimer=0;
  const from=audio.volume,t0=performance.now();
  if(!ms||from===to){audio.volume=to;done?.();return}
  fadeTimer=setInterval(()=>{
   const x=Math.min(1,(performance.now()-t0)/ms);
   audio.volume=Math.max(0,Math.min(1,from+(to-from)*x));
   if(x===1){clearInterval(fadeTimer);fadeTimer=0;done?.()}
  },30);
 }
 function silence(ms=0){
  const ticket=++serial;playing=false;
  fade(0,ms,()=>{if(serial!==ticket)return;audio.pause();try{audio.currentTime=0}catch(_){}});
 }
 function startAudio(){
  if(!searching||!read(profile)||document.hidden)return;
  if(window.speechSynthesis?.speaking||document.querySelector("dialog[open]"))return;
  if(playing)return;
  window.shoLenaLivingHero?.reset();
  if(!audio.hasAttribute("src"))audio.src=source;
  clearInterval(fadeTimer);fadeTimer=0;
  const ticket=++serial;playing=true;audio.volume=0;
  try{
   const p=audio.play();
   Promise.resolve(p).then(()=>{
    if(ticket!==serial)return;
    if(!searching||!read(profile)||document.hidden){silence();return}
    fade(level,700);
   }).catch(()=>{if(ticket===serial)silence()});
  }catch(_){silence()}
 }
 function start(){
  if(searching)return;
  profile=visibleProfile();update();searching=true;startAudio();
 }
 function stop(immediate=false){searching=false;silence(immediate?0:1200)}
 function profileChanged(){const p=visibleProfile();if(p!==profile){stop(true);profile=p}update()}
 button.addEventListener("click",e=>{
  e.preventDefault();e.stopPropagation();
  profileChanged();const enabled=!read(profile);prefs[profile]=enabled;
  try{localStorage.setItem(key(profile),enabled?"on":"off")}catch(_){}
  update();if(!enabled)silence();else if(searching)startAudio();
 });
 audio.addEventListener("error",()=>silence());
 document.addEventListener("playing",e=>{if(e.target instanceof HTMLVideoElement)stop(true)},true);
 document.addEventListener("click",e=>{
  if(e.target instanceof Element&&e.target.closest("#mic,#speak,#lenaDemo,#lenaDemoLong,#lenaDemoIntro,#homeLink"))stop(true);
 },true);
 document.addEventListener("visibilitychange",()=>{if(document.hidden)stop(true)});
 window.addEventListener("pagehide",()=>stop(true));
 window.addEventListener("hashchange",profileChanged);
 window.addEventListener("storage",e=>{if(e.key==="hh-profile"){profileChanged();return}if(e.key===key(profile)){update();if(!read(profile))silence()}});
 document.querySelector("header select")?.addEventListener("change",()=>{stop(true);profileChanged()});
 window.shoLenaSearchSound={start,stop};
 update();
})();
