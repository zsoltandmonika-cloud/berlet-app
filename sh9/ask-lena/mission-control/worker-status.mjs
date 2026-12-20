// Read-only, non-sensitive worker evidence; no account or credential data.
const SOURCE='https://raw.githubusercontent.com/zsoltandmonika-cloud/berlet-app/refs/heads/feature/sho-mission-control/sh9/ask-lena/mission-control/missions/status.json';
const DESIGN_SOURCE=SOURCE.replace('status.json','design-status.json');
const dict={
 'travel-redesign':['Smart Travel · Golden Standard','Smart Travel · Golden Standard'],
 'wallet-redesign':['Digital Wallet · Golden Standard','Digital Wallet · Golden Standard'],
 'registered':['Jóváhagyva és regisztrálva','Approved and registered'],
 'inventory':['Modulok feltérképezése','Module inventory'],
 'golden':['Golden Standard ellenőrzése','Golden Standard verification'],
 'root-theme':['Főoldal témája','Root theme'],
 'descendants':['Aloldalak és hero képek','Subpages and hero images'],
 'profiles':['Profilok, nyelvek, reszponzivitás','Profiles, languages, responsiveness'],
 'functions':['Funkcionális regresszió','Functional regression'],
 'visual-qa':['Vizuális és független QA','Visual and independent QA'],
 'release':['Kiadási csomag','Release package'],
 'assets-unavailable':['Jóváhagyott asset hiányzik','Approved asset unavailable'],
 'qa-unavailable':['QA nem elérhető','QA unavailable'],
 'design-updated':['Design bizonyíték frissítve','Design evidence updated'],
 'mission-select':['Küldetés kiválasztása','Select mission'],
 'no-active':['Nincs megjeleníthető küldetés','No missions to display'],
 'activity-snapshot':['Worker-riport · 5 mp-es lekérdezés, nem élő push','Worker report · 5-second polling, not live push'],
 'activity-realtime':['Supabase Realtime · hitelesített eseménynapló','Supabase Realtime · authorized event ledger'],
 'activity-unknown':['Aktuális művelet nem igazolt','Current operation unverified'],
 'activity-last':['Utolsó rögzített esemény','Last recorded event'],
 'activity-evidence':['GitHub bizonyíték','GitHub evidence'],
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
const designChecks=['golden','profiles','functions','visual-qa','pwa','mobile'];
const designMilestones=['inventory','golden','root-theme','descendants','profiles','functions','visual-qa','release'];
const designEvents=['registered','design-updated','mobile-tested','qa-updated'];
const designBlockers=['assets-unavailable','qa-unavailable','pwa-regression'];
const validAt=x=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z$/.test(x)&&Number.isFinite(Date.parse(x));
const duration=x=>x===null||(Number.isSafeInteger(x)&&x>=0);
export function validateStatus(data){
 if(data?.schema!==1||!Array.isArray(data.missions)||data.missions.length>20)return null;
 const ids=new Set();
 for(const m of data.missions){
  if(!m||typeof m.id!=='string'||!/^MC-\d{3,6}$/.test(m.id)||ids.has(m.id)||!['native-readiness','travel-redesign','wallet-redesign'].includes(m.kind)||!states.includes(m.state)||!validAt(m.observedAt))return null;
  ids.add(m.id);
  const design=m.kind!=='native-readiness', keys=design?designChecks:checks;
  if(!Array.isArray(m.milestones)||m.milestones.length!==8||!m.milestones.every(x=>statuses.includes(x)))return null;
  if(!m.checks||Object.keys(m.checks).length!==keys.length||!keys.every(k=>has(m.checks,k)&&statuses.includes(m.checks[k])))return null;
  if(!Array.isArray(m.events)||m.events.length>50||!m.events.every(x=>validAt(x?.at)&&(design?designEvents:eventCodes).includes(x.code)&&Date.parse(x.at)<=Date.parse(m.observedAt)))return null;
  if(!Array.isArray(m.blockers)||m.blockers.length>10||!m.blockers.every(x=>(design?designBlockers:blockerCodes).includes(x)))return null;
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
const statusColor={pass:'#79ba92',fail:'#e58f96',blocked:'#e58f96',pending:'var(--muted)'};
function statusRows(id,items){
 const el=$(id);if(!el)return;el.replaceChildren();
 for(const {status,label} of items){
  const p=document.createElement('p');p.className='empty-note';p.dataset.status=status;p.style.overflowWrap='anywhere';
  const mark=document.createElement('strong');mark.textContent=symbol[status];mark.style.color=statusColor[status];mark.style.marginInlineEnd='8px';mark.setAttribute('aria-hidden','true');
  const body=document.createElement('span');body.textContent=label+' · '+tr(status);if(status==='pass')body.style.color=statusColor.pass;
  p.append(mark,body);el.append(p);
 }
}

let current=null,connection='loading',seq=0,controller=null,selected=null;
const feedState={native:'loading',design:'loading'}, feedCache={native:null,design:null};
const realtimeCache=new Map();let realtimeConnection='offline',sinkGeneration=0;
export function combineMissionSnapshots(publicMissions,realtimeMissions,connected){
 const result=new Map(publicMissions.map(m=>[m.id,m]));
 if(connected)for(const m of realtimeMissions){
  const prior=result.get(m.id);
  // The public mission registry is authoritative; removed missions cannot reappear via stale events.
  if(!prior||prior.kind!==m.kind)continue;
  if(!prior||Date.parse(m.observedAt)>=Date.parse(prior.observedAt))result.set(m.id,m);
 }
 return [...result.values()];
}
function rebuildCurrent(){
 const missions=combineMissionSnapshots([...(feedCache.native?.missions??[]),...(feedCache.design?.missions??[])],[...realtimeCache.values()],realtimeConnection==='subscribed');
 current=missions.length?validateStatus({schema:1,missions}):null;
}
function isRealtime(m){return !!m&&realtimeConnection==='subscribed'&&realtimeCache.get(m.id)===m}
function isStale(m){return !!m&&((!isRealtime(m)&&feedState[m.kind==='native-readiness'?'native':'design']!=='online')||Date.now()-Date.parse(m.observedAt)>7200000)}
export function createRealtimeDashboardSink(){
 if(typeof document==='undefined'||document.querySelector('meta[name="sho-mc-dashboard"][content="enabled"]'))throw Error('DASHBOARD_MODE_UNAVAILABLE');
 const generation=++sinkGeneration;let active=true;realtimeCache.clear();realtimeConnection='offline';rebuildCurrent();render();
 const valid=()=>active&&generation===sinkGeneration;
 return {
  onSnapshot(value){
   if(!valid())return;
   const m=value?.snapshot;if(!validateStatus({schema:1,missions:[m]}))return;
   const prior=realtimeCache.get(m.id);
   if(prior&&Date.parse(prior.observedAt)>Date.parse(m.observedAt))return;
   realtimeCache.set(m.id,m);rebuildCurrent();render();
  },
  onState(state){
   if(!valid())return;
   realtimeConnection=state;
   if(!['connecting','catching-up','subscribed'].includes(state))realtimeCache.clear();
   rebuildCurrent();render();
  },
  close(){if(!valid())return;active=false;realtimeConnection='offline';realtimeCache.clear();rebuildCurrent();render()}
 };
}
const missionTitle=m=>m.id+' · '+tr(m.kind==='native-readiness'?'title':m.kind);
export function missionRag(m,stale=false){
 if(m.state==='blocked'||m.blockers?.length)return 'red';
 if(stale)return 'amber';
 if(m.state==='running')return 'green';
 if(m.state==='queued')return 'amber';
 return 'neutral';
}
function renderMissionList(id,activeOnly){
 const list=$(id);if(!list)return;
 const focused=document.activeElement?.dataset?.missionId;
 list.replaceChildren();
 const missions=(current?.missions??[]).filter(x=>!activeOnly||!['completed','stopped'].includes(x.state));
 for(const x of missions){
  const b=document.createElement('button');b.type='button';b.className='back';b.dataset.missionId=x.id;
  b.style.width='100%';b.style.textAlign='left';b.style.marginTop='8px';b.style.whiteSpace='normal';
  b.setAttribute('aria-pressed',String(x.id===(selected??current?.missions[0]?.id)));
  const rag=missionRag(x,isStale(x));
  b.dataset.rag=rag;
  const ragColor={green:'#79ba92',amber:'#cba260',red:'#d9818c'}[rag];
  if(ragColor)b.style.borderColor=ragColor;

  b.textContent=missionTitle(x)+' · '+tr(x.state)+' · '+statusModel(x).percent+'% · '+lap(x.elapsedMs)+(isStale(x)?' · '+tr('stale'):'');
  const last=document.createElement('small');last.style.display='block';last.style.marginTop='4px';last.style.opacity='.85';last.textContent=tr('last')+': '+date(x.observedAt)+(x.events.length?' · '+tr(x.events[x.events.length-1].code):'');b.append(last);
  b.addEventListener('click',()=>{selected=x.id;render();if(id==='mc-project-list'){document.querySelector('.global-nav [data-view="home"]')?.click();$('mc-mission-name')?.scrollIntoView({block:'nearest'})}else{list.querySelector('[aria-pressed="true"]')?.focus()}});
  list.append(b);
  if(focused===x.id) b.focus({preventScroll:true});
 }
 if(!missions.length||Object.values(feedState).includes('offline')){
  const note=document.createElement('p');note.className='empty-note';note.textContent=tr(connection==='loading'?'loading':Object.values(feedState).includes('offline')?'offline':'no-active');list.append(note);
 }
}
export function activityModel(m,stale){
 const latest=[...(m?.events??[])].sort((a,b)=>Date.parse(b.at)-Date.parse(a.at)).slice(0,4);
 return {status:!m||stale||m.state==='running'?'activity-unknown':m.blockers?.length?'blocked':m.state,latest,evidence:m?.evidence??null};
}
function renderActivity(m,stale){
 const model=activityModel(m,stale);
 plain('mc-live-current',tr(model.status));
 plain('mc-live-source',tr(isRealtime(m)?'activity-realtime':'activity-snapshot')+(stale?' · '+tr('stale'):''));
 plain('mc-live-last',m?tr('last')+': '+date(m.observedAt):tr('activity-unknown'));
 rows('mc-events',model.latest.map(e=>date(e.at)+' · '+tr(e.code)));
 const evidence=$('mc-live-evidence');
 if(evidence){evidence.hidden=!model.evidence;if(model.evidence){evidence.href='https://github.com/zsoltandmonika-cloud/berlet-app/commit/'+model.evidence;evidence.textContent=tr('activity-evidence')+' · '+model.evidence.slice(0,7)}else evidence.removeAttribute('href')}
}
function render(){
 renderMissionList('mc-status-list',true);
 renderMissionList('mc-project-list',false);
 const m=current?.missions.find(x=>x.id===selected)??current?.missions[0];
 const design=m&&m.kind!=='native-readiness';
 const stale=isStale(m);
 const state=stale?'stale':connection;
 plain('mc-connection',tr(state)+(feedState.design==='offline'||feedState.native==='offline'?' · '+tr('offline'):''));plain('mc-timer-connection',tr('notLive'));
 renderActivity(m,!!stale);
 if(!m){
  selected=null;plain('mc-mission-name',tr('no-active'));plain('mc-mission-note',tr('no-active'));plain('mc-active-note',tr(state==='online'?'no-active':state));plain('mc-detail-mission',tr('no-active'));
  for(const id of ['mc-progress','mc-elapsed','mc-active-elapsed','mc-active-time','mc-lap','mc-waiting','mc-testing','mc-development','mc-detail-lap','mc-detail-active','mc-detail-development','mc-detail-testing','mc-detail-waiting'])plain(id,'—');
  plain('mc-active-blocked','0');
  const track=document.querySelector('.progress-track');if(track){track.style.removeProperty('background');track.removeAttribute('aria-label')}
  for(const id of ['mc-milestones','mc-timeline','mc-status-log','mc-history-events','mc-status-blockers','mc-status-tests','mc-events'])rows(id,[]);
  return;
 }
 const p=statusModel(m),title=missionTitle(m);
 plain('mc-mission-name',title);
 plain('mc-mission-note',tr(m.state)+' · '+tr('last')+': '+date(m.observedAt));
 plain('mc-progress',p.percent+'% ('+p.completed+'/'+p.total+')');
 const track=document.querySelector('.progress-track');if(track){track.style.background='linear-gradient(90deg,var(--accent) '+p.percent+'%,transparent '+p.percent+'%)';track.setAttribute('aria-label',p.percent+'%')}
 plain('mc-active-note',title+' · '+tr(m.state)+' · '+tr('last')+': '+date(m.observedAt)+(stale?' · '+tr('stale'):''));
 plain('mc-elapsed',lap(m.elapsedMs));plain('mc-active-elapsed',lap(m.elapsedMs));plain('mc-active-time',lap(m.activeMs));plain('mc-lap',lap(m.elapsedMs));plain('mc-waiting',lap(m.waitingMs));plain('mc-testing',lap(m.testingMs));plain('mc-development',lap(m.developmentMs));plain('mc-active-blocked',String(m.blockers.length));plain('mc-detail-lap',lap(m.elapsedMs));plain('mc-detail-active',lap(m.activeMs));plain('mc-detail-development',lap(m.developmentMs));plain('mc-detail-testing',lap(m.testingMs));plain('mc-detail-waiting',lap(m.waitingMs));plain('mc-detail-timer-note',tr('notLive'));plain('mc-detail-mission',title);
 statusRows('mc-milestones',m.milestones.map((x,i)=>({status:x,label:'M'+(i+1)+' · '+tr(design?designMilestones[i]:'m'+(i+1))})));
 const events=m.events.map(e=>date(e.at)+' · '+tr(e.code));rows('mc-timeline',events);rows('mc-status-log',events);rows('mc-history-events',events.slice().reverse());
 rows('mc-status-blockers',m.blockers.map(x=>'⚠ '+tr(x)));
 statusRows('mc-status-tests',(design?designChecks:checks).map(k=>({status:m.checks[k],label:tr(k)+(k==='pwa'&&m.pwaFailures?' · '+m.pwaFailures+' '+tr('failures'):'')})));

}
async function readFeed(url,key,signal){
 const response=await fetch(url+'?t='+Date.now(),{credentials:'omit',cache:'no-store',redirect:'error',signal});
 if(!response.ok)throw Error('UNAVAILABLE');
 const raw=await response.text();if(raw.length>64000)throw Error('SIZE');
 const value=validateStatus(JSON.parse(raw));if(!value)throw Error('INVALID');
 if(value.missions.some(m=>(key==='native')!==(m.kind==='native-readiness')))throw Error('INVALID_FEED_KIND');
 if(feedCache[key]&&value.missions.some(m=>feedCache[key].missions.some(old=>old.id===m.id&&Date.parse(old.observedAt)>Date.parse(m.observedAt))))throw Error('REGRESSION');
 return value;
}
async function refresh(){
 if(document.hidden)return;
 const n=++seq;controller?.abort();controller=new AbortController();const local=controller;
 const timer=setTimeout(()=>local.abort(),12000);
 try{
  const result=await Promise.allSettled([readFeed(SOURCE,'native',local.signal),readFeed(DESIGN_SOURCE,'design',local.signal)]);
  if(n!==seq)return;
  ['native','design'].forEach((key,i)=>{const x=result[i];if(x.status==='fulfilled'){feedCache[key]=x.value;feedState[key]='online'}else{feedState[key]='offline'}});
  rebuildCurrent();
  connection=result.every(x=>x.status==='fulfilled')?'online':current?.missions.length?'stale':'offline';
 }finally{clearTimeout(timer);if(n===seq){controller=null;render()}}
}
// Preserve the authenticated planning backend if a server explicitly enables it.
if(typeof document!=='undefined'&&!document.querySelector('meta[name="sho-mc-dashboard"][content="enabled"]')){
 $('mc-refresh').hidden=false;$('mc-refresh').addEventListener('click',refresh);
 $('language')?.addEventListener('change',()=>queueMicrotask(render));
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh()});
 window.addEventListener('pageshow',refresh);
 window.addEventListener('pagehide',()=>{seq++;controller?.abort();controller=null});
 window.addEventListener('online',refresh);
 window.addEventListener('focus',()=>{if(!document.hidden)refresh()});
 setInterval(()=>{if(!controller)refresh()},5000);
 render();refresh();
}
