// Presentation-only mobile keyboard accommodation. No changes to recipient data.
export function createRecipientViewport({root,area,getInput,isActive,doc=root.ownerDocument,win=doc.defaultView}){
 let frame=0,main=null,watching=false,observer=null;
 const viewport=win?.visualViewport;
 const reset=()=>{
  delete area.dataset.keyboardVisible;
  area.style.removeProperty('--co-recipient-list-height');
  if(main){main.style.removeProperty('--co-recipient-main-height');delete main.dataset.recipientKeyboard;main=null}
 };
 function stop(){
  if(frame){win.cancelAnimationFrame(frame);frame=0}
  if(watching){viewport?.removeEventListener('resize',schedule);viewport?.removeEventListener('scroll',schedule);win.removeEventListener('resize',schedule);win.removeEventListener('pagehide',stop);observer?.disconnect();observer=null;watching=false}
  reset();
 }
 function adjust(){
  frame=0;
  if(!root.isConnected||area.hidden||!isActive()){stop();return}
  const input=getInput();
  if(!input||!viewport||viewport.width>700||Math.abs((viewport.scale||1)-1)>.05||win.innerHeight-viewport.height<100){reset();return}
  const next=root.closest('.co-content');
  if(!next){reset();return}
  if(main&&main!==next)reset();main=next;
  const bottom=viewport.offsetTop+viewport.height;
  const initial=main.getBoundingClientRect();
  const maxHeight=Math.floor(bottom-Math.max(initial.top,viewport.offsetTop)-4);
  if(maxHeight<90){reset();return}
  main.dataset.recipientKeyboard='true';
  main.style.setProperty('--co-recipient-main-height',maxHeight+'px');
  area.dataset.keyboardVisible='true';
  area.style.setProperty('--co-recipient-list-height',Math.max(46,Math.min(170,Math.floor(viewport.height-170)))+'px');
  const box=main.getBoundingClientRect(),field=input.getBoundingClientRect(),panel=area.getBoundingClientRect();
  const top=Math.max(box.top,viewport.offsetTop)+4,end=Math.min(box.bottom,bottom)-4;
  if(end<=top)return;
  // Reveal input and as much of the suggestion panel as fits without scrolling the input away.
  const targetEnd=Math.min(panel.bottom,field.top+end-top);
  const delta=field.top<top?field.top-top:Math.min(Math.max(0,targetEnd-end),Math.max(0,field.top-top));
  if(Math.abs(delta)>1)main.scrollTop+=delta;
 }
 function schedule(){
  if(!win||!root.isConnected||area.hidden||!isActive()){stop();return}
  if(!watching){
   watching=true;viewport?.addEventListener('resize',schedule);viewport?.addEventListener('scroll',schedule);win.addEventListener('resize',schedule);win.addEventListener('pagehide',stop);
   if(win.MutationObserver){observer=new win.MutationObserver(()=>{if(!root.isConnected||area.hidden||!isActive())stop()});observer.observe(doc.body,{childList:true,subtree:true});observer.observe(area,{attributes:true,attributeFilter:['hidden']})}
  }
  if(!frame)frame=win.requestAnimationFrame(adjust);
 }
 return {schedule,stop};
}
