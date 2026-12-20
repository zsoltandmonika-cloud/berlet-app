// Read-only, non-sensitive worker evidence; no account or credential data.
const SOURCE='https://raw.githubusercontent.com/zsoltandmonika-cloud/berlet-app/refs/heads/feature/sho-mission-control/sh9/ask-lena/mission-control/missions/status.json';
const dict={
 title:['Native Bridge · élesítési felkészítés','Native Bridge · production readiness'],
 queued:['Következő futásra vár','Awaiting next run'],running:['Futás megfigyelve','Run observed'],blocked:['Elakadt','Blocked'],completed:['Befejezve','Completed'],stopped:['Leállítva','Stopped'],
 pass:['Sikeres','Passed'],fail:['Sikertelen','Failed'],pending:['Hátravan','Pending'],
 online:['Worker-riport · ellenőrzött állapot','Worker report · recorded state'],stale:['Korábbi worker-riport · frissítés késik','Previous worker report · update delayed'],loading:['Worker-riport betöltése…','Loading worker report…'],offline:['Worker-riport nem érhető el','Worker report unavailable'],
 last:['Utolsó igazolt állapot','Last verified state'],notLive:['Nem folyamatos élő időmérés','Not a continuous live timer'],
 freeze:['v0.26 zárolás','v0.26 freeze'],renderer:['Megjelenítés azonossága','Renderer parity'],syntax:['JavaScript szintaxis','JavaScript syntax'],legacy:['Meglévő kereső változatlan','Legacy search unchanged'],pwa:['PWA regresszió','PWA regression'],mobile:['Mobilos böngészőteszt','Mobile browser test'],
 'hosted-auth':['Hosztolt OpenAI hozzáférés nincs igazolva','Hosted OpenAI access unverified'],'pwa-regression':['PWA regressziós ellenőrzés hibás','PWA regression check failed'],
 'pwa-fail':['PWA QA sikertelen','PWA QA failed'],'freeze-verified':['Zárolt verzió és integráció ellenőrizve','Frozen release and integration verified'],
 'runtime-checked':['Felhős futtatás ellenőrizve','Cloud runtime reviewed'],'mobile-tested':['Mobilos teszt rögzítve','Mobile test recorded'],'security-reviewed':['Biztonsági ellenőrzés rögzítve','Security review recorded'],'release-reviewed':['Kiadási terv ellenőrizve','Release plan reviewed'],'qa-updated':['QA eredmények frissítve','QA results updated'],
 failures:['hibás ellenőrzés','failed checks'],
 m1:['Zárolt verzió ellenőrzése','Frozen release verification'],m2:['Felhő és jogosultság','Cloud and entitlement'],m3:['Integrációs szerződés','Integration contract'],m4:['Mobilos és streaming tesztek','Mobile and streaming tests'],m5:['Biztonság és költség','Security and cost'],m6:['Regressziós QA','Regression QA'],m7:['Kiadás előkészítése','Release preparation'],m8:['QA összefoglaló','QA report']
};
const has=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
const states=['queued','running','blocked','completed','stopped'],checks=['freeze','renderer','syntax','legacy','pwa','mobile'],statuses=['pass','fail','pending','blocked'];
const eventCodes=['pwa-fail','freeze-verified','runtime-checked','mobile-tested','security-reviewed','release-reviewed','qa-updated'],blockerCodes=['hosted-auth','pwa-regression'];
const validAt=x=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z$/.test(x)&&Number.isFinite(Date.parse(x));
const duration=x=>x===null||(Number.isSafeInteger(x)&&x>=0);
export function validateStatus(data){
 if(data?.schema!==1||!Array.isArray(data.missions)||data.missions.length<1||data.missions.length>20)return null;
 const ids=new Set();
 for(const m of data.missions){
  if(!m||typeof m.id!=='string'||!/^MC-\d{3,6}$/.test(m.id)||ids.has(m.id)||m.kind!=='native-readiness'||!states.includes(m.state)||!validAt(m.observedAt))return null;
  ids.add(m.id);
  if(!Array.isArray(m.milestones)||m.milestones.length!==8||!m.milestones.every(x=>statuses.includes(x)))return null;
  if(!m.checks||Object.keys(m.checks).length!==checks.length||!checks.every(k=>has(m.checks,k)&&statuses.includes(m.checks[k])))return null;
  if(!Array.isArray(m.events)||m.events.length>50||!m.events.every(x=>validAt(x?.at)&&eventCodes.includes(x.code)&&Date.parse(x.at)<=Date.parse(m.observedAt)))return null;
  if(!Array.isArray(m.blockers)||m.blockers.length>10||!m.blockers.every(x=>blockerCodes.includes(x)))return null;
  if(!Number.isInteger(m.pwaFailures)||m.pwaFailures<0||m.pwaFailures>1000||!['elapsedMs','activeMs','testingMs','waitingMs','developmentMs'].every(k=>duration(m[k])))return null;
  if(typeof m.evidence!=='string'||!/^[a-f0-9]{40}$/.test(m.evidence))return null;
  if(m.state==='completed'&&(m.milestones.some(x=>x!=='pass')||m.blockers.length))return null;
 }
 return data;
}
export function statusModel(m){
 return {completed:m.milestones.filter(x=>x==='pass').length,total:m.milestones.length,percent:Math.floor(100*m.milestones.filter(x=>x==='pass').length/m.milestones.length)};
}
const $=id=>document.getElementById(id);
const tr=k=>dict[k]?.[document.documentElement.lang==='en'?1:0]??k;
const date=s=>new Date(s).toLocaleString(document.documentElement.lang==='en'?'en-GB':'hu-HU');
function plain(id,value){const el=$(id);if(!el)return;delete el.dataset.i18n;el.textContent=value}
function rows(id,values){const el=$(id);if(!el)return;el.replaceChildren();for(const value of values){const p=document.createElement('p');p.className='empty-note';p.style.overflowWrap='anywhere';p.textContent=value;el.append(p)}}
function lap(ms){if(ms===null)return '—';const pad=(n,w=2)=>String(n).padStart(w,'0');return pad(Math.floor(ms/3600000))+':'+pad(Math.floor(ms/60000)%60)+':'+pad(Math.floor(ms/1000)%60)+'.'+pad(ms%1000,3)}
const symbol={pass:'✓',fail:'✗',pending:'○',blocked:'⚠'};
let current=null,connection='loading',seq=0,controller=null;
function render(){
 const m=current?.missions[0];
 const stale=m&&(connection!=='online'||Date.now()-Date.parse(m.observedAt)>7200000);
 const state=stale?'stale':connection;
 plain('mc-connection',tr(state));plain('mc-timer-connection',tr('notLive'));
 if(!m){plain('mc-active-note',tr(state));return}
 const p=statusModel(m),title=m.id+' · '+tr('title');
 plain('mc-mission-name',title);
 plain('mc-mission-note',tr(m.state)+' · '+tr('last')+': '+date(m.observedAt));
 plain('mc-progress',p.percent+'% ('+p.completed+'/'+p.total+')');
 const track=document.querySelector('.progress-track');if(track){track.style.background='linear-gradient(90deg,var(--accent) '+p.percent+'%,transparent '+p.percent+'%)';track.setAttribute('aria-label',p.percent+'%')}
 plain('mc-active-note',title+' · '+tr(m.state)+' · '+tr('last')+': '+date(m.observedAt)+(stale?' · '+tr('stale'):''));
 plain('mc-elapsed',lap(m.elapsedMs));plain('mc-active-elapsed',lap(m.elapsedMs));plain('mc-active-time',lap(m.activeMs));plain('mc-lap',lap(m.elapsedMs));plain('mc-waiting',lap(m.waitingMs));plain('mc-testing',lap(m.testingMs));plain('mc-development',lap(m.developmentMs));plain('mc-active-blocked',String(m.blockers.length));
 rows('mc-milestones',m.milestones.map((x,i)=>symbol[x]+' M'+(i+1)+' · '+tr('m'+(i+1))+' · '+tr(x)));
 const events=m.events.map(e=>date(e.at)+' · '+tr(e.code));rows('mc-events',events.slice(-8).reverse());rows('mc-timeline',events);rows('mc-status-log',events);
 rows('mc-status-blockers',m.blockers.map(x=>'⚠ '+tr(x)));
 rows('mc-status-tests',checks.map(k=>symbol[m.checks[k]]+' '+tr(k)+' · '+tr(m.checks[k])+(k==='pwa'&&m.pwaFailures?' · '+m.pwaFailures+' '+tr('failures'):'')));
 rows('mc-status-list',current.missions.map(x=>x.id+' · '+tr('title')+' · '+tr(x.state)+' · '+statusModel(x).percent+'%'));
}
async function refresh(){
 if(document.hidden)return;
 const n=++seq;controller?.abort();controller=new AbortController();const local=controller;
 const timer=setTimeout(()=>local.abort(),12000);
 try{
  const response=await fetch(SOURCE+'?t='+Math.floor(Date.now()/60000),{credentials:'omit',cache:'no-store',redirect:'error',signal:local.signal});
  if(!response.ok)throw Error('UNAVAILABLE');
  const raw=await response.text();if(raw.length>64000)throw Error('SIZE');
  const next=validateStatus(JSON.parse(raw));if(!next)throw Error('INVALID');
  if(n!==seq)return;
  if(current&&next.missions.some(m=>current.missions.some(old=>old.id===m.id&&Date.parse(old.observedAt)>Date.parse(m.observedAt))))throw Error('REGRESSION');
  current=next;connection='online';
 }catch{if(n!==seq)return;connection='offline'}finally{clearTimeout(timer)}
 if(n===seq)render();
}
// Preserve the authenticated planning backend if a server explicitly enables it.
if(typeof document!=='undefined'&&!document.querySelector('meta[name="sho-mc-dashboard"][content="enabled"]')){
 $('mc-refresh').hidden=false;$('mc-refresh').addEventListener('click',refresh);
 $('language')?.addEventListener('change',()=>queueMicrotask(render));
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh()});
 window.addEventListener('pageshow',refresh);
 window.addEventListener('pagehide',()=>{seq++;controller?.abort()});
 setInterval(refresh,60000);
 render();refresh();
}
