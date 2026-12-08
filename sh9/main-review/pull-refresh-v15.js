/* Main Page only: deliberate downward swipe at scroll top triggers one real reload.
   Works in installed PWA / WebView without depending on native overscroll.
   No changes to app data, viewport dimensions, navigation or shared refresh audio. */
(function(w,d){
 'use strict';
 const root=d.documentElement,shell=d.querySelector('main.shell');
 if(!shell||root.dataset.shoMainV9!=='on'||!w.matchMedia('(max-width:600px) and (orientation:portrait)').matches||!('ontouchstart' in w||navigator.maxTouchPoints>0))return;
 root.dataset.shoMainPullRefresh='on';
 let gesture=null,committed=false,blockedUntil=0,indicator=null;
 const threshold=76;
 function modalOpen(){return !!d.querySelector('[aria-modal="true"]:not([hidden])')}
 function topOfScroll(el){
  if(w.scrollY>1)return false;
  for(let n=el;n&&n!==shell;n=n.parentElement){if(n.scrollTop>1)return false}
  return true;
 }
 function hint(text){if(!indicator){indicator=d.createElement('div');indicator.className='sho-main-refresh-hint';indicator.setAttribute('role','status');indicator.setAttribute('aria-live','polite');shell.appendChild(indicator)}indicator.textContent=text;indicator.hidden=false}
 function reset(){gesture=null;if(indicator)indicator.hidden=true}
 shell.addEventListener('touchstart',e=>{
  reset();
  if(committed||e.touches.length!==1||modalOpen()||root.dataset.shoMainV9!=='on')return;
  const target=e.target instanceof Element?e.target:null;
  if(!target||target.closest('input,textarea,select,[contenteditable="true"],nav.nav,.sho-unified-dock,#sh9OtaIndicatorV1043')||!topOfScroll(target))return;
  const t=e.touches[0];gesture={x:t.clientX,y:t.clientY,id:t.identifier,dy:0,pulled:false};
 },{passive:true});
 shell.addEventListener('touchmove',e=>{
  if(!gesture)return;
  if(e.touches.length!==1||modalOpen()){reset();return}
  const t=e.touches[0],dx=t.clientX-gesture.x,dy=t.clientY-gesture.y;
  if(t.identifier!==gesture.id||dy< -10||Math.abs(dx)>Math.max(14,dy*.65)){reset();return}
  if(dy<12&&!gesture.pulled)return;
  if(!topOfScroll(e.target)){reset();return}
  gesture.pulled=true;gesture.dy=dy;
  if(e.cancelable)e.preventDefault();
  hint(dy>=threshold?'Engedd el a frissítéshez':'Húzd le a frissítéshez');
 },{passive:false});
 shell.addEventListener('touchend',e=>{
  if(!gesture)return;
  const g=gesture;reset();
  if(g.pulled){blockedUntil=Date.now()+450;if(e.cancelable)e.preventDefault()}
  if(g.pulled&&g.dy>=threshold&&!committed&&!modalOpen()){
   committed=true;hint('Frissítés…');w.location.reload();
  }
 },{passive:false});
 shell.addEventListener('touchcancel',reset,{passive:true});
 shell.addEventListener('click',e=>{if(Date.now()<blockedUntil){e.preventDefault();e.stopImmediatePropagation()}},true);
 w.addEventListener('pageshow',()=>{committed=false;blockedUntil=0;reset()});
})(window,document);
