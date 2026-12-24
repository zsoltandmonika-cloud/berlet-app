/* Rebel Léna Chef: inline, click-to-play Living Hero. Static hero remains the layout anchor. */
(function(){
  "use strict";
  if(new URLSearchParams(location.search).get("livingHero")==="0")return;
  const home=document.getElementById("homeView");
  const banner=home?.querySelector(".lena-master-banner-final");
  const pic=banner?.querySelector(":scope > img");
  if(!banner||!pic||banner.dataset.livingHeroV4)return;
  banner.dataset.livingHeroV4="1";
  const video=document.createElement("video");
  video.id="lenaLivingHeroVideoV4";
  video.preload="none";video.playsInline=true;video.setAttribute("playsinline","");
  video.setAttribute("webkit-playsinline","");video.setAttribute("aria-hidden","true");
  video.disablePictureInPicture=true;video.disableRemotePlayback=true;
  video.controls=false;video.loop=false;
  video.src="assets/lena-living-hero-final.mp4?v=6";
  Object.assign(video.style,{position:"absolute",display:"none",pointerEvents:"none",zIndex:"2",objectFit:"fill",maxWidth:"none",maxHeight:"none",margin:"0",padding:"0",border:"0",opacity:"1",background:"#171614"});
  const hotspot=document.createElement("button");
  hotspot.id="lenaLivingHeroHotspotV4";hotspot.type="button";
  hotspot.setAttribute("aria-label","Léna bemutatkozásának lejátszása");
  hotspot.setAttribute("aria-pressed","false");
  hotspot.title="Léna bemutatkozása";
  Object.assign(hotspot.style,{position:"absolute",zIndex:"4",display:"block",background:"transparent",border:"0",borderRadius:"0",boxShadow:"none",padding:"0",margin:"0",cursor:"pointer",minWidth:"0",minHeight:"0",lineHeight:"0",WebkitTapHighlightColor:"transparent"});
  const css=document.createElement("style");
  css.textContent="#homeView .lena-master-banner-final #homeTimerBtn{z-index:10!important} #lenaLivingHeroHotspotV4:focus-visible{outline:2px solid #e8c99a!important;outline-offset:-3px!important}";
  document.head.append(css);banner.append(video,hotspot);
  let requested=false,serial=0;
  function positionOffset(token,free){
    if(token==="left"||token==="top")return 0;
    if(token==="right"||token==="bottom")return free;
    if(token==="center")return free/2;
    if(/%$/.test(token))return free*parseFloat(token)/100;
    if(/px$/.test(token))return parseFloat(token)||0;
    return free/2;
  }
  function align(){
    const b=banner.getBoundingClientRect(),r=pic.getBoundingClientRect(),c=getComputedStyle(pic);
    if(!r.width||!r.height)return;
    const iw=pic.naturalWidth||1873,ih=pic.naturalHeight||546;
    const fit=c.objectFit;
    let w=r.width,h=r.height;
    if(fit==="cover"||fit==="contain"||fit==="scale-down"||fit==="none"){
      const factor=fit==="cover"?Math.max(r.width/iw,r.height/ih):fit==="contain"?Math.min(r.width/iw,r.height/ih):fit==="none"?1:Math.min(1,r.width/iw,r.height/ih);
      w=iw*factor;h=ih*factor;
    }
    const pos=c.objectPosition.trim().split(/\s+/);
    const x=r.left-b.left-banner.clientLeft+positionOffset(pos[0]||"50%",r.width-w);
    const y=r.top-b.top-banner.clientTop+positionOffset(pos[1]||"50%",r.height-h);
    const put=(el,l,t,ww,hh)=>Object.assign(el.style,{left:l+"px",top:t+"px",width:ww+"px",height:hh+"px"});
    put(video,x,y,w,h);
    // Character-only click region, not the existing spice/timer/recipe buttons.
    const left=Math.max(0,x+w*.17),top=Math.max(0,y+h*.025);
    const right=Math.min(banner.clientWidth,x+w*.415),bottom=Math.min(banner.clientHeight,y+h*.995);
    put(hotspot,left,top,Math.max(0,right-left),Math.max(0,bottom-top));
  }
  function reset(){
    requested=false;serial++;video.pause();video.style.display="none";pic.style.visibility="";
    try{video.currentTime=0}catch(_){}
    hotspot.setAttribute("aria-pressed","false");
    hotspot.setAttribute("aria-label","Léna bemutatkozásának lejátszása");
    banner.removeAttribute("data-living-hero-playing");
  }
  function toggle(){
    if(requested){reset();return;}
    if(home.hidden||document.hidden)return;
    align();requested=true;const ticket=++serial;
    hotspot.setAttribute("aria-pressed","true");hotspot.setAttribute("aria-label","Léna bemutatkozásának leállítása");
    try{video.currentTime=0}catch(_){}
    try{
      const p=video.play();
      if(p?.catch)p.catch(()=>{if(ticket===serial)reset();});
    }catch(_){reset();}
  }
  hotspot.addEventListener("click",e=>{e.preventDefault();e.stopPropagation();toggle()});
  video.addEventListener("playing",()=>{if(!requested){video.pause();return;}align();video.style.display="block";pic.style.visibility="hidden";banner.dataset.livingHeroPlaying="1";});
  video.addEventListener("ended",reset);
  video.addEventListener("error",reset);
  banner.addEventListener("click",e=>{if(requested&&e.target.closest("button,a")&&e.target.closest("button,a")!==hotspot&&e.target.closest("button,a")?.id!=="homeTimerBtn")reset();},true);
  document.addEventListener("visibilitychange",()=>{if(document.hidden)reset()});
  window.addEventListener("pagehide",reset);
  if(typeof MutationObserver==="function")new MutationObserver(()=>{if(home.hidden)reset();else align()}).observe(home,{attributes:true,attributeFilter:["hidden"]});
  if(typeof ResizeObserver==="function")new ResizeObserver(align).observe(banner);
  window.addEventListener("resize",align,{passive:true});pic.addEventListener("load",align);align();
})();
