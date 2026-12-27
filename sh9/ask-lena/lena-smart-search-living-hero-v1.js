/* Ask Léna 2 Living Hero: click to play the approved, mixed intro inline.
 * No autoplay, no extra visible controls, and no search-engine changes.
 * Until both assets are available, the existing portrait remains untouched. */
(function(){
  "use strict";
  if(new URLSearchParams(location.search).get("livingHero")==="0"||window.shoLenaLivingHero)return;
  const host=document.getElementById("portraits"),body=document.body;
  if(!host||!body)return;
  const posterURL=new URL("Ask_Lena_2_Smart_Search_Intro.jpg?v=1",document.baseURI).href;
  const videoURL=new URL("Ask_Lena_2_Smart_Search_Intro.mp4?v=1",document.baseURI).href;
  const mobile=matchMedia("(max-width:700px) and (orientation:portrait)");
  const byId=id=>document.getElementById(id);
  const video=document.createElement("video");
  video.id="shoLenaLivingHeroVideoV1";video.preload="none";video.playsInline=true;
  video.setAttribute("playsinline","");video.setAttribute("webkit-playsinline","");
  video.setAttribute("aria-hidden","true");video.controls=false;video.loop=false;
  video.disablePictureInPicture=true;video.disableRemotePlayback=true;
  Object.assign(video.style,{position:"absolute",display:"block",opacity:"0",pointerEvents:"none",maxWidth:"none",maxHeight:"none",margin:"0",padding:"0",border:"0"});
  const hotspot=document.createElement("button");
  hotspot.id="shoLenaLivingHeroHotspotV1";hotspot.type="button";
  hotspot.setAttribute("aria-label","Léna és Lilli bemutatójának lejátszása");
  hotspot.setAttribute("aria-pressed","false");
  Object.assign(hotspot.style,{position:"fixed",display:"none",zIndex:"3",background:"transparent",border:"0",borderRadius:"0",boxShadow:"none",padding:"0",margin:"0",minHeight:"0",minWidth:"0",lineHeight:"0",cursor:"pointer",WebkitTapHighlightColor:"transparent"});
  const css=document.createElement("style");
  css.textContent="#shoLenaLivingHeroHotspotV1:focus-visible{outline:2px solid #e8c99a!important;outline-offset:-3px!important}";
  document.head.append(css);body.append(hotspot);
  let available=false,requested=false,serial=0,raf=0;
  const hidden=id=>!byId(id)||byId(id).hidden;
  function active(){
    return host.dataset.livingHeroPersonality==="luxury"&&!document.hidden&&
      !body.classList.contains("lena-key-admin")&&!body.classList.contains("lena-full-answer")&&
      (!mobile.matches||body.classList.contains("lena-idle-clean"))&&
      hidden("latest")&&hidden("recovery")&&hidden("answerProgress")&&hidden("idleDrawer")&&
      byId("ask")?.getAttribute("aria-busy")!=="true"&&
      document.activeElement!==byId("draft")&&!document.querySelector("dialog[open],#settings[open]");
  }
  function portrait(){
    const imgs=host.querySelectorAll(":scope > img");
    return imgs.length===1?imgs[0]:null;
  }
  function reset(){
    requested=false;serial++;video.pause();video.style.opacity="0";
    if(video.isConnected)video.remove();
    try{video.currentTime=0}catch(_){}
    hotspot.setAttribute("aria-pressed","false");
    hotspot.setAttribute("aria-label","Léna és Lilli bemutatójának lejátszása");
    host.removeAttribute("data-living-hero-playing");
  }
  function align(pic){
    const r=pic.getBoundingClientRect(),h=host.getBoundingClientRect(),c=getComputedStyle(pic);
    if(!r.width||!r.height)return false;
    Object.assign(video.style,{left:(r.left-h.left-host.clientLeft)+"px",top:(r.top-h.top-host.clientTop)+"px",width:r.width+"px",height:r.height+"px",objectFit:c.objectFit,objectPosition:c.objectPosition});
    let left=Math.max(0,r.left),right=Math.min(innerWidth,r.right),top=Math.max(0,r.top),bottom=Math.min(innerHeight,r.bottom);
    if(mobile.matches){
      const header=document.querySelector("body > header"),dock=byId("persistentSearchDock");
      if(header?.getClientRects().length)top=Math.max(top,header.getBoundingClientRect().bottom+3);
      if(dock?.getClientRects().length)bottom=Math.min(bottom,dock.getBoundingClientRect().top-3);
    }
    const w=right-left,hh=bottom-top;
    if(w<20||hh<20)return false;
    Object.assign(hotspot.style,{left:left+"px",top:top+"px",width:w+"px",height:hh+"px",display:"block"});
    return true;
  }
  function sync(){
    const pic=portrait();
    if(available&&pic&&host.dataset.livingHeroPersonality==="luxury"&&
       /\/lena-lilli-golden-master-20261227\.png(?:\?|$)/.test(pic.src)){
      pic.src=posterURL;
    }
    if(!available||!active()||!pic||pic.src!==posterURL||!pic.complete||!pic.naturalWidth||!align(pic)){
      hotspot.style.display="none";if(requested)reset();return;
    }
  }
  function schedule(){if(!raf)raf=requestAnimationFrame(()=>{raf=0;sync()})}
  function toggle(){
    if(requested){reset();return}
    const pic=portrait();if(!available||!active()||!pic||pic.src!==posterURL||!align(pic))return;
    requested=true;const ticket=++serial;
    hotspot.setAttribute("aria-pressed","true");
    hotspot.setAttribute("aria-label","Léna és Lilli bemutatójának leállítása");
    if(!video.hasAttribute("src"))video.src=videoURL;
    host.append(video);try{video.currentTime=0}catch(_){}
    try{const p=video.play();if(p?.catch)p.catch(()=>{if(ticket===serial)reset()})}catch(_){reset()}
  }
  hotspot.addEventListener("click",e=>{e.preventDefault();e.stopPropagation();toggle()});
  video.addEventListener("playing",()=>{if(!requested||!active()){reset();return}const pic=portrait();if(!pic||!align(pic)){reset();return}video.style.opacity="1";host.dataset.livingHeroPlaying="1"});
  video.addEventListener("ended",reset);
  video.addEventListener("error",reset);
  document.addEventListener("pointerdown",e=>{if(requested&&e.target instanceof Element&&!hotspot.contains(e.target)&&e.target.closest("button,a,input,textarea,select,summary,[role=button],dialog"))reset()},true);
  document.addEventListener("focusin",e=>{if(requested&&e.target!==hotspot)reset();schedule()});
  document.addEventListener("focusout",schedule);
  document.addEventListener("keydown",e=>{if(e.key==="Escape"&&requested)reset()});
  document.addEventListener("visibilitychange",()=>{if(document.hidden)reset();schedule()});
  window.addEventListener("pagehide",reset);
  window.addEventListener("hashchange",()=>{reset();schedule()});
  window.addEventListener("storage",e=>{if(e.key==="hh-profile"){reset();schedule()}});
  byId("portraits").addEventListener("load",schedule,true);
  window.addEventListener("resize",schedule,{passive:true});
  window.addEventListener("scroll",schedule,{passive:true});
  mobile.addEventListener("change",schedule);
  if(window.visualViewport){visualViewport.addEventListener("resize",schedule,{passive:true});visualViewport.addEventListener("scroll",schedule,{passive:true})}
  if(window.ResizeObserver){const ro=new ResizeObserver(schedule);ro.observe(host);const d=byId("persistentSearchDock");if(d)ro.observe(d)}
  const observer=new MutationObserver(schedule);
  observer.observe(host,{childList:true,subtree:true,attributes:true,attributeFilter:["src","data-living-hero-personality"]});
  observer.observe(body,{attributes:true,attributeFilter:["class"]});
  for(const id of ["latest","recovery","answerProgress","idleDrawer","ask","settings"]){const el=byId(id);if(el)observer.observe(el,{attributes:true,attributeFilter:["hidden","aria-busy","open"]})}
  window.shoLenaLivingHero={reset};
  (async()=>{
    try{
      const response=await fetch(videoURL,{method:"HEAD",cache:"no-store"});
      if(!response.ok||!/^video\/mp4(?:;|$)/i.test(response.headers.get("content-type")||""))return;
      const poster=new Image();poster.src=posterURL;
      await poster.decode();
      available=true;schedule();
    }catch(_){/* Safe fallback: existing hero, no extra controls. */}
  })();
})();
