/* HealthHub SPA: one authenticated read-only credit meter, scoped to active
 * medical/medication search surfaces. Audio is sent only on explicit mic use. */
(function(w,d){
'use strict';
if(w.HHCentralVoiceV1)return;
const vault=()=>w.HH_DAILY_HEALTH_SYNC_V319,field=()=>w.SHOFieldVoice;
const authorized=()=>vault()?.hasVoiceSession?.()===true;
const client=()=>vault()?.getVoiceClient?.();
const medical=()=>d.getElementById('hhLenaSmart299')?.classList.contains('on')===true;
const medication=()=>d.getElementById('healthSection')?.classList.contains('on')===true&&w.healthSectionKind==='medications'&&!!d.querySelector('.shoMedInlineV1');
const modal=()=>d.getElementById('shoMedSearchV1');
const activeModal=()=>modal()?.open===true&&modal().dataset.detail!=='true';
let scheduled=false,scope=null;
function refreshGauge(){
 const host=modal();
 const key=host?.open?(activeModal()?'modal':null):(d.querySelector('dialog[open]')?null:medical()?'medical':medication()?'medication':null);
 const next=authorized()&&!d.hidden?key:null;
 if(scope!==next){field()?.cancel();scope=next}
 if(next)field()?.mountGauge(client(),next==='modal'?host:null);
 else field()?.unmountGauge();
}
function schedule(){if(scheduled)return;scheduled=true;w.requestAnimationFrame(()=>{scheduled=false;refreshGauge()})}
function bind(options){
 return field()?.bind({...options,client,allowed:authorized,manageGauge:false});
}
function changed(){field()?.cancel();field()?.unmountGauge();scope=null;schedule()}
function init(){
 if(d.body&&typeof MutationObserver==='function')new MutationObserver(schedule).observe(d.body,{subtree:true,childList:true,attributes:true,attributeFilter:['class','open','hidden','data-detail']});
 schedule();
}
for(const e of ['healthhub:central-auth-changed','healthhub:profile-changed'])w.addEventListener(e,changed);
w.addEventListener('storage',e=>{if(!e.key||['hh-profile','hh-supabase-health-session-v1','hh-health-vault-trusted-device-v332'].includes(e.key))changed()});
w.addEventListener('pageshow',schedule);w.addEventListener('pagehide',()=>{field()?.cancel();field()?.unmountGauge();scope=null});
d.addEventListener('visibilitychange',schedule);
if(d.readyState==='loading')d.addEventListener('DOMContentLoaded',init,{once:true});else init();
w.HHCentralVoiceV1=Object.freeze({bind,refreshGauge:schedule,medical,medication,activeModal,authorized});
})(window,document);
