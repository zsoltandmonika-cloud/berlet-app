/* Family Guard only: pull down on the non-map hero at scroll top to perform
 * the same real reload as browser Refresh. Native Smart Match reload reset
 * owns session clearing; no extra BKK, GPS or data mutations. */
(function(w,d){
 "use strict";
 const hero=d.querySelector(".guardian-hero"),root=d.documentElement;
 if(!hero||(!("ontouchstart" in w)&&!(navigator.maxTouchPoints>0)))return;
 if(new URL(w.location.href).searchParams.get("sh9Transit")==="1")return;
 let gesture=null,committed=false;
 const threshold=76;
 function modalOpen(){return Array.from(d.querySelectorAll('[aria-modal="true"],dialog[open]')).some(el=>!el.closest("[hidden]")&&el.getClientRects().length>0&&getComputedStyle(el).visibility!=="hidden")}
 function atTop(el){
  if(w.scrollY>1||d.scrollingElement?.scrollTop>1)return false;
  for(let n=el;n;n=n.parentElement)if(n.scrollTop>1)return false;
  return true;
 }
 function reset(){gesture=null}
 hero.addEventListener("touchstart",e=>{
  reset();
  if(committed||e.touches.length!==1||modalOpen())return;
  const target=e.target instanceof Element?e.target:null;
  if(!target||target.closest("button,input,textarea,select,[contenteditable=true],nav,[role=button],.map-card,#guardianMap")||!atTop(target))return;
  const t=e.touches[0];gesture={x:t.clientX,y:t.clientY,id:t.identifier,dy:0,pulled:false};
 },{passive:true});
 hero.addEventListener("touchmove",e=>{
  if(!gesture)return;
  if(e.touches.length!==1||modalOpen()){reset();return}
  const t=e.touches[0],dx=t.clientX-gesture.x,dy=t.clientY-gesture.y;
  if(t.identifier!==gesture.id||dy< -10||Math.abs(dx)>Math.max(14,dy*.65)||!atTop(e.target)){reset();return}
  if(dy<12&&!gesture.pulled)return;
  // A native scroll that already took over must not trigger a second reload.
  if(!e.cancelable){reset();return}
  e.preventDefault();gesture.pulled=true;gesture.dy=dy;
 },{passive:false});
 hero.addEventListener("touchend",e=>{
  if(!gesture)return;
  const g=gesture;reset();
  if(!g.pulled||g.dy<threshold||committed||modalOpen())return;
  if(e.cancelable)e.preventDefault();
  committed=true;w.location.reload();
 },{passive:false});
 hero.addEventListener("touchcancel",reset,{passive:true});
 w.addEventListener("pageshow",()=>{committed=false;reset()});
 root.dataset.guardianPullRefresh="on";
})(window,document);
