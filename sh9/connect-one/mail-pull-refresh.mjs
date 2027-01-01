// Touch-only pull-to-refresh; horizontal swipe and normal scrolling remain native.
export const PULL_THRESHOLD=72;
export function pullDirection(dx,dy,previous='pending'){
 if(previous!=='pending')return previous;
 if(Math.max(Math.abs(dx),Math.abs(dy))<8)return 'pending';
 return dy>0&&dy>Math.abs(dx)*1.3?'pull':'ignore';
}

// Reconcile the refreshed head, preserving already loaded older pages within
// the rolling window. A complete first page is authoritative for the list.
export function mergeRefreshedMail(previous,fresh,{hasNext,now=Date.now()}){
 const byKey=new Map(fresh.map(row=>[row.key,row]));
 if(hasNext){
  const cutoff=now-90*86400000;
  const oldest=fresh.length?Math.min(...fresh.map(r=>Date.parse(r.at))):Infinity;
  for(const row of previous){
   const at=Date.parse(row.at);
   if(!byKey.has(row.key)&&at>=cutoff&&at<=oldest)byKey.set(row.key,row);
  }
 }
 return [...byKey.values()].sort((a,b)=>b.at.localeCompare(a.at)||a.key.localeCompare(b.key));
}

export function attachMailPullRefresh({scroller,view,indicator,label,isActive,isBusy,onRefresh,en=false}){
 let gesture=null,running=false,disposed=false,suppressUntil=0;
 const t=(hu,english)=>en?english:hu;
 const active=()=>!disposed&&isActive()&&view.isConnected;
 const paint=(state,dy=0)=>{
  indicator.hidden=state==='idle';
  indicator.dataset.state=state;
  indicator.style.setProperty('--co-pull-height',Math.min(54,Math.max(20,dy*.65))+'px');
  label.textContent=state==='refreshing'?t('Levelek frissítése…','Refreshing mail…'):state==='ready'?t('Engedd el a frissítéshez','Release to refresh'):t('Húzd lefelé a frissítéshez','Pull down to refresh');
 };
 function reset(){gesture=null;if(!running)paint('idle')}
 async function trigger(){
  if(!active()||running||isBusy())return false;
  running=true;paint('refreshing',100);
  try{return await onRefresh()}
  finally{running=false;if(active())paint('idle')}
 }
 function start(e){
  reset();
  if(!active()||running||isBusy()||scroller.scrollTop>1||e.touches.length!==1||!view.contains(e.target))return;
  if(e.target.closest?.('input,textarea,select,form,a,[contenteditable],.co-swipe-delete,summary,button:not(.co-signature-mail-row)'))return;
  const p=e.touches[0];gesture={id:p.identifier,x:p.clientX,y:p.clientY,mode:'pending',dy:0};
 }
 function move(e){
  if(!gesture)return;
  if(!active()||running||isBusy()||e.touches.length!==1){reset();return}
  const p=e.touches[0];if(p.identifier!==gesture.id){reset();return}
  const dx=p.clientX-gesture.x,dy=p.clientY-gesture.y;
  if(gesture.mode==='pending'&&scroller.scrollTop>1){reset();return}
  gesture.mode=pullDirection(dx,dy,gesture.mode);
  if(gesture.mode==='ignore'){reset();return}
  if(gesture.mode!=='pull')return;
  if(e.cancelable)e.preventDefault();
  gesture.dy=Math.max(0,dy);
  paint(gesture.dy>=PULL_THRESHOLD?'ready':'pulling',gesture.dy);
 }
 function end(e){
  if(!gesture)return;
  const g=gesture;gesture=null;
  if(g.mode==='pull'){
   if(e.cancelable)e.preventDefault();
   suppressUntil=Date.now()+350;
   if(g.dy>=PULL_THRESHOLD&&active()&&!isBusy()){void trigger();return}
  }
  if(!running)paint('idle');
 }
 function cancel(){reset()}
 function click(e){
  if(active()&&view.contains(e.target)&&suppressUntil>Date.now()&&e.detail!==0){suppressUntil=0;e.preventDefault();e.stopImmediatePropagation()}
 }
 scroller.addEventListener('touchstart',start,{capture:true,passive:true});
 scroller.addEventListener('touchmove',move,{capture:true,passive:false});
 scroller.addEventListener('touchend',end,{capture:true,passive:false});
 scroller.addEventListener('touchcancel',cancel,{capture:true,passive:true});
 scroller.addEventListener('click',click,true);
 return {trigger,dispose(){disposed=true;gesture=null;scroller.removeEventListener('touchstart',start,true);scroller.removeEventListener('touchmove',move,true);scroller.removeEventListener('touchend',end,true);scroller.removeEventListener('touchcancel',cancel,true);scroller.removeEventListener('click',click,true);paint('idle')}};
}
