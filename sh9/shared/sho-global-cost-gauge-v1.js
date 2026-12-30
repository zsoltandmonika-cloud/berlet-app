/* SHO shared read-only credit meter. Existing authenticated client only.
 * Never starts AI inference or stores billing data or credentials. */
(function(root){
'use strict';
const REFERENCE=5000000000,FRESH=360000,INTERVAL=60000,SERVER='https://vhsrupphzcjkdrusonzh.supabase.co';
const format=new Intl.NumberFormat('hu-HU',{minimumFractionDigits:2,maximumFractionDigits:2});
function model(d,now=Date.now()){
 const age=now-Date.parse(d?.checkedAt||'');
 if(d?.creditStatus!=='ESTIMATED'||!Number.isSafeInteger(d.estimatedRemainingNano)||d.estimatedRemainingNano<0||!Number.isFinite(age)||age< -30000||age>=FRESH)return null;
 const raw=d.estimatedRemainingNano*100/REFERENCE,percent=Math.min(100,raw);
 return {label:'≈'+format.format(raw)+'%',percent,rag:percent<=10?'red':percent<=30?'amber':'green',expires:Date.parse(d.checkedAt)+FRESH};
}
function paint(meter,d,now=Date.now()){
 const m=model(d,now);meter.hidden=!m;
 if(!m){meter.querySelector('span').textContent='';meter.removeAttribute('aria-valuenow');meter.removeAttribute('aria-valuetext');meter.removeAttribute('title');return null;}
 meter.dataset.rag=m.rag;meter.style.setProperty('--balance-fill',m.percent+'%');
 meter.querySelector('span').textContent=m.label;meter.setAttribute('aria-valuenow',String(m.percent));
 const description=m.label+' · Becsült fennmaradó közös keret (5 USD referencia). A számlázás késhet.';
 meter.setAttribute('aria-valuetext',description);meter.title=description;return m;
}
function attach({client,server,publishableKey,meter:existing}={}){
 if(!client?.auth||server!==SERVER||!publishableKey||typeof document==='undefined')return null;
 const meter=existing||document.createElement('div');
 if(meter.dataset.shoCreditAttached)return null;
 meter.dataset.shoCreditAttached='1';meter.classList.add('sho-global-cost-gauge');meter.hidden=true;
 meter.setAttribute('role','meter');meter.setAttribute('aria-label','Becsült közös AI-kredit');meter.setAttribute('aria-valuemin','0');meter.setAttribute('aria-valuemax','100');
 if(!meter.querySelector('i'))meter.append(document.createElement('i'));
 if(!meter.querySelector('span'))meter.append(document.createElement('span'));
 const style=document.createElement('style');style.textContent='body .sho-global-cost-gauge{pointer-events:none;position:fixed;z-index:41;bottom:calc(7px + env(safe-area-inset-bottom,0px));left:50%;transform:translateX(-50%);width:min(92vw,1058px);height:3px;gap:6px;align-items:center;background:transparent!important;box-shadow:none!important;color:#71b69a!important}body .sho-global-cost-gauge:not([hidden]){display:flex}body .sho-global-cost-gauge[hidden]{display:none!important}body .sho-global-cost-gauge[data-rag=amber]{color:#d9b36b!important}body .sho-global-cost-gauge[data-rag=red]{color:#d47b7b!important}body .sho-global-cost-gauge i{display:block;flex:1;min-width:0;height:100%;border-radius:4px;box-shadow:none!important;background:linear-gradient(to right,currentColor 0 var(--balance-fill,0%),#ffffff20 var(--balance-fill,0%) 100%)!important}body .sho-global-cost-gauge span{flex:0 0 60px;text-align:right;font:600 10px/11px system-ui,sans-serif;font-variant-numeric:tabular-nums;white-space:nowrap;color:inherit}';document.head.append(style);
 if(!existing)document.body.append(meter);
 let epoch=0,owner='',last=0,pending=null,expiry=null,stopped=false,abort=null;
 const hide=()=>{clearTimeout(expiry);expiry=null;paint(meter,null)};
 function reset(){epoch++;abort?.abort();abort=null;pending=null;last=0;owner='';hide();}
 async function refresh(force=false){
  if(stopped||document.hidden)return;
  const startEpoch=epoch;let session;
  try{session=(await client.auth.getSession())?.data?.session}catch{if(startEpoch===epoch)reset();return;}
  if(stopped||startEpoch!==epoch)return;
  const id=session?.user?.id;if(!id||!session.access_token){reset();return}
  if(owner!==id){reset();owner=id}
  if(pending)return pending;
  if(!force&&Date.now()-last<INTERVAL)return;
  last=Date.now();const runEpoch=epoch,controller=new AbortController();abort=controller;
  const timeout=setTimeout(()=>controller.abort(),25000);
  const task=(async()=>{try{
   const r=await fetch(SERVER+'/functions/v1/sho-live-credit-bridge-v1',{method:'POST',headers:{apikey:publishableKey,Authorization:'Bearer '+session.access_token,'Content-Type':'application/json'},body:JSON.stringify({action:'ledger_status'}),redirect:'error',cache:'no-store',signal:controller.signal});
   if(!r.ok)throw Error('credit_unavailable');
   const d=await r.json();const current=(await client.auth.getSession())?.data?.session?.user?.id;
   if(stopped||runEpoch!==epoch||owner!==id||current!==id||document.hidden)return;
   clearTimeout(expiry);const m=paint(meter,d);if(m)expiry=setTimeout(hide,Math.max(0,m.expires-Date.now()));
  }catch{if(runEpoch===epoch)hide()}finally{clearTimeout(timeout);if(abort===controller)abort=null;}})();
  pending=task;try{await task}finally{if(pending===task)pending=null;}
 }
 const onVisible=()=>{if(document.hidden)reset();else void refresh()};
 const onStorage=e=>{if(!e.key||e.key==='hh-guardian-family-auth-v785'||e.key==='hh-profile'){reset();void refresh();}};
 const onPageHide=()=>reset(),onPageShow=()=>void refresh();
 const sub=client.auth.onAuthStateChange?.((event,session)=>{if(event==='SIGNED_OUT'||!session||owner&&session.user?.id!==owner){reset()}if(session)setTimeout(()=>void refresh(),0)});
 document.addEventListener('visibilitychange',onVisible);root.addEventListener('storage',onStorage);root.addEventListener('pagehide',onPageHide);root.addEventListener('pageshow',onPageShow);
 const timer=setInterval(()=>void refresh(),INTERVAL);void refresh();
 return {refresh,stop(){stopped=true;reset();clearInterval(timer);sub?.data?.subscription?.unsubscribe?.();document.removeEventListener('visibilitychange',onVisible);root.removeEventListener('storage',onStorage);root.removeEventListener('pagehide',onPageHide);root.removeEventListener('pageshow',onPageShow);style.remove();delete meter.dataset.shoCreditAttached}};
}
root.SHOCostGauge=Object.freeze({model,paint,attach});
})(globalThis);
