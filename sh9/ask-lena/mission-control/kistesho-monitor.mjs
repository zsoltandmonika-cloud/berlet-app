// Real owner telemetry only. A running job has no measured page-level progress in worker v1.
import {readProjectAccess,projectApi} from './project-inbox.mjs?v=20261221-5';
const states=new Set(['queued','running','done','failed','expired']);
const date=s=>typeof s==='string'&&Number.isFinite(Date.parse(s))?Date.parse(s):null;
const nonneg=x=>Number.isSafeInteger(x)&&x>=0;
export function normalizeTwinStatus(d){
 if(d?.schema!=='kistesho.status/1'||date(d.checked_at)===null||!Array.isArray(d.reports)||d.reports.length>5)throw Error('STATUS_PROTOCOL');
 const reports=d.reports.map(r=>{
  if(!r||!nonneg(r.attempted)||r.attempted<1||r.attempted>200||!nonneg(r.loaded)||!nonneg(r.failed)||r.loaded+r.failed!==r.attempted||date(r.at)===null||!/^[0-9a-f]{40}$/.test(r.commit)||typeof r.stable!=='boolean'||![r.overflow,r.jsErrors,r.screenshots].every(nonneg)||r.screenshots>r.attempted)throw Error('REPORT_PROTOCOL');
  return {...r,score:Math.round(1000*r.loaded/r.attempted)/10};
 });
 const job=j=>j===null?null:(!j||!states.has(j.state)||!['qa_inventory','latest_report'].includes(j.action)||date(j.created_at)===null)?(()=>{throw Error('JOB_PROTOCOL')})():{action:j.action,state:j.state,created_at:j.created_at,started_at:j.started_at,finished_at:j.finished_at};
 const active=job(d.active),lastJob=job(d.last_job);
 if(active&&!['queued','running'].includes(active.state))throw Error('ACTIVE_PROTOCOL');
 if(d.heartbeat!==null&&date(d.heartbeat)===null)throw Error('HEARTBEAT_PROTOCOL');
 return {checkedAt:d.checked_at,heartbeat:d.heartbeat,active,lastJob,reports};
}
export async function fetchTwinStatus({access,config,fetcher=globalThis.fetch,now=Date.now()}){
 if(!access?.token||access.expiresAt<=now+60000)return {state:'login'};
 if(config?.supabaseUrl?.replace(/\/$/,'')!==projectApi||!config.publishableKey)return {state:'unavailable'};
 const r=await fetcher(projectApi+'/functions/v1/sho-kistesho-status-v1',{method:'POST',headers:{apikey:config.publishableKey,Authorization:'Bearer '+access.token,'Content-Type':'application/json'},body:'{}',redirect:'error',cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(10000)});
 if(r.status===401)return {state:'login'};if(r.status===403)return {state:'denied'};if(!r.ok)return {state:'unavailable'};
 return {state:'ready',data:normalizeTwinStatus(await r.json())};
}
export function twinIndicator(d){
 const age=d.heartbeat===null?null:Math.max(0,Date.parse(d.checkedAt)-Date.parse(d.heartbeat));
 // v1 worker sends heartbeat at job claim, not during work.
 return d.active?.state==='running'?'running':age!==null&&age<=180000?'online':'unconfirmed';
}
export function mountTwinMonitor({configReady=Promise.resolve()}={}){
 const anchor=document.getElementById('mc-project-inbox');if(!anchor||document.getElementById('mc-kistesho-monitor'))return;
 const n=(tag,text,cls)=>{const a=document.createElement(tag);if(text!==undefined)a.textContent=text;if(cls)a.className=cls;return a};
 const lang=document.getElementById('language'),tr=(hu,en)=>lang?.value==='en'?en:hu;
 const card=n('section',undefined,'card fields');card.id='mc-kistesho-monitor';card.setAttribute('aria-labelledby','mc-kistesho-title');
 const title=n('h2','💎 kisteSHO · Digital Twin');title.id='mc-kistesho-title';
 const state=n('p',undefined,'notice'),score=n('strong'),meter=n('progress'),meta=n('p',undefined,'empty-note'),job=n('p'),history=n('details'),head=n('summary'),list=n('div',undefined,'stack'),refresh=n('button');
 meter.max=100;meter.setAttribute('aria-label','QA oldalbetöltési sikeresség');meter.style.width='100%';
 history.append(head,list);refresh.type='button';card.append(title,state,score,meter,meta,job,history,refresh);anchor.after(card);
 let latest={state:'loading'},busy=false,seq=0;
 const read=()=>readProjectAccess(sessionStorage,localStorage);
 const fmt=s=>date(s)===null?'–':new Date(s).toLocaleString(lang?.value==='en'?'en-GB':'hu-HU',{month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit'});
 function render(){
  const data=latest.data,r=data?.reports[0];
  refresh.textContent=tr('Frissítés','Refresh');refresh.disabled=busy;
  head.textContent=tr('Korábbi QA eredmények','Previous QA results');list.replaceChildren();
  card.dataset.state=latest.state;
  if(latest.state!=='ready'){
   state.textContent=latest.state==='login'?tr('Központi Vault-belépés szükséges.','Central Vault login required.'):latest.state==='denied'?tr('Nincs tulajdonosi jogosultság.','Owner access required.'):latest.state==='loading'?tr('Beolvasás…','Loading…'):tr('Telemetria nem elérhető.','Telemetry unavailable.');
   score.hidden=meter.hidden=meta.hidden=job.hidden=history.hidden=true;return;
  }
  const indicator=twinIndicator(data);
  state.textContent=indicator==='running'?tr('🔵 QA fut · átvétel igazolt','🔵 QA running · claim confirmed'):indicator==='online'?tr('🟢 Oracle worker elérhető','🟢 Oracle worker online'):tr('🟡 Kapcsolat jelenleg nem igazolt','🟡 Connection unconfirmed');
  score.hidden=meter.hidden=meta.hidden=!r;job.hidden=false;history.hidden=data.reports.length<2;
  if(r){
   score.textContent=r.score.toLocaleString(lang?.value==='en'?'en-GB':'hu-HU',{maximumFractionDigits:1})+'/100 · '+tr('utolsó QA oldalbetöltés','last QA page-load score');
   meter.value=r.score;
   meta.textContent=r.loaded+'/'+r.attempted+' '+tr('sikeres','passed')+' · '+r.failed+' '+tr('sikertelen','failed')+' · '+r.screenshots+' '+tr('képernyőkép','screenshots')+' · '+fmt(r.at)+' · '+r.commit.slice(0,8)+(r.stable?'':' · '+tr('változó snapshot','unstable snapshot'));
   for(const a of data.reports)list.append(n('p',fmt(a.at)+' · '+a.score.toLocaleString(lang?.value==='en'?'en-GB':'hu-HU')+'/100 · '+a.loaded+'/'+a.attempted+' · '+a.commit.slice(0,8)));
  }
  const active=data.active,last=data.lastJob;
  const label=s=>({queued:tr('Sorban áll','Queued'),running:tr('Fut','Running'),done:tr('Befejeződött','Finished'),failed:tr('QA nem teljesült','QA failed'),expired:tr('Lejárt','Expired')})[s]||'–';
  job.textContent=(active?tr('Aktuális feladat: ','Current job: '):tr('Utolsó feladat: ','Last job: '))+label((active||last)?.state)+' · '+tr('Utolsó worker-jel: ','Last worker signal: ')+fmt(data.heartbeat);
  if(active?.state==='running')job.textContent+=' · '+tr('Indult: ','Started: ')+fmt(active.started_at)+' · '+tr('Élő oldalankénti % még nem mérhető.','Live page-level % not yet measured.');
  if(active?.state==='queued')job.textContent+=' · '+tr('Átvételre vár.','Awaiting claim.');
 }
 async function load(){
  if(document.hidden||busy)return;
  busy=true;const id=++seq,a=read();render();
  try{await configReady;const result=await fetchTwinStatus({access:a,config:window.HH_CENTRAL_VAULT});if(id===seq&&read()?.token===a?.token)latest=result}
  catch{if(id===seq)latest={state:'unavailable'}}
  finally{busy=false;render();if(id!==seq&&!document.hidden)void load()}
 }
 const reset=()=>{seq++;latest={state:'loading'};render();if(!busy)void load()};
 refresh.addEventListener('click',load);lang?.addEventListener('change',()=>queueMicrotask(render));
 for(const event of ['healthhub:central-auth-changed','storage'])window.addEventListener(event,reset);
 window.addEventListener('pagehide',()=>{seq++;latest={state:'loading'};render()});
 window.addEventListener('pageshow',load);document.addEventListener('visibilitychange',()=>{if(!document.hidden)void load()});
 setInterval(()=>{if(!document.hidden)void load()},15000);
 render();void load();
}
