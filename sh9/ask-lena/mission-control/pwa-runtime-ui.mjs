// Integrated SHO PWA owner controller. Same existing DOM and native route.
import {applyLanguage} from './i18n.mjs';
import {createUsageGauge} from './codex-plan-gauge.mjs?v=20261230-3';
import {readRuntime} from './personal-runtime-link.mjs?v=20261221-5';
import {createPwaTransport} from './pwa-runtime-transport.mjs?v=20261224-project-execution-5';
const runtime=readRuntime(localStorage),transport=createPwaTransport({runtime});
const reconnectKey='sho-mc-auto-reconnect-v1';
let auto=false,nextAttempt=0,failures=0,departing=false;
try{auto=localStorage.getItem(reconnectKey)===runtime}catch{}
function remember(value){auto=value;try{if(value)localStorage.setItem(reconnectKey,runtime);else localStorage.removeItem(reconnectKey)}catch{}}
function defer(){failures=Math.min(5,failures+1);nextAttempt=Date.now()+Math.min(30000,1000*2**failures)}
function restored(){failures=0;nextAttempt=0}
function reconnectNotice(){msg(tr('Kapcsolat megszakadt. Automatikus újracsatlakozás…','Connection interrupted. Reconnecting automatically…'))}

const $=id=>document.getElementById(id);
const el=(tag,txt,cls)=>{const n=document.createElement(tag);if(txt!==undefined)n.textContent=txt;if(cls)n.className=cls;return n};
const button=(txt,fn,cls)=>{const n=el('button',txt,cls);n.type='button';n.addEventListener('click',fn);return n};
let lang='hu',missions=[],selected=null,active=null,busy=false,loading=false,authenticated=false,connected=false,view='home',tasks=[],executionReady=false,pilotMode=false,pilotReady=false;
try{lang=localStorage.getItem('sho-mission-control-language')==='en'?'en':'hu'}catch{}
const tr=(hu,en)=>lang==='en'?en:hu;
const msg=s=>{$('private-message').textContent=s==='PRIVATE_NETWORK_UNAVAILABLE'?tr('Nem érhető el az Oracle. Ellenőrizd a Tailscale-t, és engedélyezd a böngésző helyi hálózati hozzáférését.','Oracle unavailable. Check Tailscale and allow browser local network access.'):s==='PRIVATE_OWNER_ONLY'?tr('A privát Oracle kapcsolat nincs engedélyezve ehhez a tulajdonoshoz vagy PWA-hoz.','The private Oracle connection is not authorized for this owner or PWA.'):s};
const stateNames={queued:['TERVEZET','QUEUED'],running:['FUT','RUNNING'],paused:['SZÜNETEL','PAUSED'],completed:['KÉSZ · FELÜLVIZSGÁLAT','COMPLETED · REVIEW'],blocked:['ELAKADT','BLOCKED'],stopped:['LEÁLLÍTVA','STOPPED']};
const status=m=>m?tr(...(stateNames[m.status]??[m.status,m.status])):'—';
const ms=n=>Number.isSafeInteger(n)&&n>=0?(n/1000).toFixed(3)+' '+tr('mp','s'):'—';
const lap=n=>{if(!Number.isSafeInteger(n)||n<0)return '--:--:--.---';const p=(v,w=2)=>String(v).padStart(w,'0');return p(Math.floor(n/3600000))+':'+p(Math.floor(n/60000)%60)+':'+p(Math.floor(n/1000)%60)+'.'+p(n%1000,3)};
function set(id,txt){if($(id))$(id).textContent=txt}
function listInto(id,nodes){if($(id))$(id).replaceChildren(...nodes)}
const current=()=>missions.find(m=>m.id===selected)??null;
const usageGauge=createUsageGauge(document);let codexUsage=null;
document.querySelector('.mission-card .section-head').after(usageGauge.root);
function renderUsage(){usageGauge.root.hidden=!authenticated;usageGauge.update(authenticated&&connected?codexUsage:null,{lang});}
const projectStatusCard=el('section',undefined,'card fields');projectStatusCard.id='mc-oracle-project-status';
const projectStatusTitle=el('h2'),projectStatusNote=el('p',undefined,'empty-note'),projectStatusList=el('div',undefined,'stack');
projectStatusCard.append(projectStatusTitle,projectStatusNote,projectStatusList);document.querySelector('#home-view').prepend(projectStatusCard);
let projectSnapshot=null,projectError=null,projectLoading=false,projectNext=0,projectEpoch=0,projectControlBusy=false;
function clearProjectStatus(){projectEpoch++;projectSnapshot=null;projectError=null;projectNext=0;renderProjectStatus()}
function validAutonomy(rows){
 return Array.isArray(rows)&&rows.length===2&&new Set(rows.map(r=>r.requestId)).size===2&&rows.every(r=>['MC-002','MC-003'].includes(r.requestId)&&['not-armed','queued','awaiting-qa','paused','blocked','release-review'].includes(r.state)&&(r.revision===null||Number.isSafeInteger(r.revision)&&r.revision>=0)&&Number.isSafeInteger(r.completedMilestones)&&r.completedMilestones>=0&&r.completedMilestones<=6&&typeof r.operationActive==='boolean'&&typeof r.adaptersReady==='boolean'&&Array.isArray(r.commands)&&new Set(r.commands).size===r.commands.length&&r.commands.every(a=>['start','pause','resume'].includes(a))&&['not-started','merge-intent','deploying','rollback-intent','restoring','published','rolled-back','hold'].includes(r.releaseStage));
}
function validIntegration(x){
 if(x?.mode==='development-execution')return x.configured===true&&typeof x.activationEnabled==='boolean'&&x.providerBillingVerified===false&&x.productionWrites===false&&x.releaseAuthorized===false&&x.reason===(x.activationEnabled?'DEVELOPMENT_ENABLED':'OWNER_POLICY_DISABLED');
 return x?.mode==='suspended-integration'&&typeof x.configured==='boolean'&&Number.isInteger(x.enrolledTrustRoles)&&x.enrolledTrustRoles>=0&&x.enrolledTrustRoles<=4&&x.requiredTrustRoles===4&&(!x.configured||x.enrolledTrustRoles===4)&&x.activationEnabled===false&&x.producerOperationVerified===false&&x.productionWrites===false&&['TRUST_SOURCES_NOT_ENROLLED','LIVE_ADAPTER_CHAIN_INCOMPLETE','ACTIVATION_DISABLED_PENDING_ACCEPTANCE','TRUST_OR_RUNTIME_CONFIGURATION_UNVERIFIED'].includes(x.reason);
}
function commandAvailable(row,action){
 const current=projectSnapshot?.autonomy?.find(p=>p.requestId===row.requestId);
 return !!current&&current.revision===row.revision&&current.commands.includes(action)&&current.adaptersReady===true&&current.operationActive===false&&projectSnapshot?.integration?.activationEnabled===true&&Date.now()-projectSnapshot.observedAt<=15000;
}
async function projectCommand(row,action){
 if(projectControlBusy||!authenticated||!connected||!commandAvailable(row,action))return;
 if(action==='start'&&!window.confirm(tr('Elindítod a jóváhagyott projektet a rögzített hatókörrel és 0 Ft extra kerettel?','Start the approved project within its locked scope and zero extra budget?')))return;
 projectControlBusy=true;renderProjectStatus();const epoch=projectEpoch;
 try{await api('/api/projects/'+row.requestId+'/command',{action,revision:row.revision});if(epoch===projectEpoch)msg(tr('Projektparancs elfogadva.','Project command accepted.'))}
 catch(e){if(epoch===projectEpoch)msg(e.message)}
 finally{projectControlBusy=false;projectNext=0;if(epoch===projectEpoch){renderProjectStatus();void refreshProjectStatus()}}
}
function renderAutonomy(card,x){
 const a=projectSnapshot.autonomy?.find(p=>p.requestId===x.requestId);
 if(!a){card.append(el('small',tr('Autonóm vezérlés nem elérhető.','Autonomous control unavailable.')));return}
 card.append(el('p',tr('Autonóm állapot: ','Autonomous state: ')+a.state+' · '+a.completedMilestones+'/6'),el('small',tr('Kiadási tranzakció: ','Release transaction: ')+a.releaseStage));
 if(!a.adaptersReady||projectSnapshot.integration?.activationEnabled!==true)card.append(el('small',tr('Végrehajtás felfüggesztve.','Execution suspended.')));
 for(const action of a.commands.filter(action=>commandAvailable(a,action))){
  const labels={start:['Indítás','Start'],pause:['Szüneteltetés','Pause'],resume:['Folytatás','Resume']};
  const b=button(tr(...labels[action]),()=>projectCommand(a,action));b.disabled=projectControlBusy;card.append(b);
 }
}
function renderProjectStatus(){
 projectStatusTitle.textContent=tr('Oracle · projektvégrehajtás','Oracle · project execution');
 projectStatusNote.textContent=!authenticated||!connected?tr('Privát kapcsolat szükséges.','Private connection required.'):projectError?tr('Projektállapot nem elérhető.','Project status unavailable.'):!projectSnapshot?tr('Állapot beolvasása…','Reading status…'):tr('Valós Oracle állapot · ','Actual Oracle state · ')+new Date(projectSnapshot.observedAt).toLocaleTimeString(lang==='en'?'en-US':'hu-HU');
 projectStatusList.replaceChildren();if(!authenticated||!connected||!projectSnapshot||projectError)return;
 if(projectSnapshot.mode==='clean-start'){projectStatusNote.textContent=tr('Nincs aktív projekt · tiszta indulás','No active projects · clean start');projectStatusList.append(el('small',tr('Új Codex-motor elfogadása függőben.','New Codex engine acceptance pending.')));return}
 const integration=projectSnapshot.integration;
 if(integration){
  const labels={TRUST_SOURCES_NOT_ENROLLED:['Hitelesítő források hiányoznak','Trust sources not enrolled'],LIVE_ADAPTER_CHAIN_INCOMPLETE:['Hiányos adapterlánc','Adapter chain incomplete'],ACTIVATION_DISABLED_PENDING_ACCEPTANCE:['Elfogadási kapuk függőben','Acceptance gates pending'],TRUST_OR_RUNTIME_CONFIGURATION_UNVERIFIED:['Hitelesítés vagy runtime nem igazolt','Trust or runtime unverified']};
  const item=el('div',undefined,'fields');item.id='mc-oracle-integration';
  if(integration.mode==='development-execution'){
   item.append(el('strong',integration.activationEnabled?tr('Oracle · projektvégrehajtás aktív','Oracle · project execution active'):tr('Oracle · végrehajtás tiltva','Oracle · execution disabled')),el('small',tr('Előfizetési keret · 0 Ft extra költségkeret','Included plan · zero extra budget')),el('small',tr('Élesítés: tényleges végső QA szükséges','Release: actual final QA required')));
  }else item.append(el('strong',tr('Oracle integráció · aktiválás tiltva','Oracle integration · activation disabled')),el('small',tr('Hitelesítő szerepkörök: ','Trust roles: ')+integration.enrolledTrustRoles+'/'+integration.requiredTrustRoles),el('small',tr('Blokkoló: ','Blocker: ')+tr(...labels[integration.reason])));
  projectStatusList.append(item);
 }else projectStatusList.append(el('small',tr('A szerver integrációs állapota nem igazolt.','Server integration status unverified.')));
 const observer=projectSnapshot.observer;if(observer){const label={IDLE:observer.mode==='development-execution'?tr('Ütemező aktív · készenlét','Scheduler active · ready'):tr('Ütemező aktív · megfigyelés','Scheduler active · observing'),RUNNING:tr('Ütemező · végrehajtás','Scheduler · executing'),ACTIVE:tr('Ütemező · aktív projekt','Scheduler · active project'),HOLD:tr('Ütemező blokkolva','Scheduler on hold'),STALE:tr('Ütemező nem frissül','Scheduler stale'),UNAVAILABLE:tr('Ütemező állapota nem elérhető','Scheduler unavailable')}[observer.status];projectStatusList.append(el('p',label+(observer.observedAt===null?'':' · '+new Date(observer.observedAt).toLocaleTimeString(lang==='en'?'en-US':'hu-HU')),'empty-note'));}
 for(const x of projectSnapshot.projects){const r=el('article',undefined,'card fields');r.append(el('strong',x.requestId+' · '+(x.requestId==='MC-003'?'Digital Wallet':'Smart Travel')),el('p',tr('Terv: ','Plan: ')+x.plan+' · '+x.files+' '+tr('fájl','files')),el('small',tr('Korábbi végrehajtás: ','Legacy execution: ')+x.execution+(x.reason?' · '+x.reason:'')));if(x.progress){const p=x.progress;r.append(el('p',tr('Következő fázis: ','Next phase: ')+p.phase),el('p',tr('Kódcsomagok: ','Code batches: ')+p.generatedBatches+'/'+p.totalBatches),el('p','M2 · Offline QA: '+p.m2OfflineQa),el('p','M3 · Hero QA: '+p.m3OfflineQa),el('small','M4 · '+p.m4));if(p.reason)r.append(el('small',p.reason));if(p.releaseBlockers.length)r.append(el('small',tr('Blokkoló: ','Blocker: ')+p.releaseBlockers.join(', ')));for(const event of p.events)r.append(el('small',event));}else if(x.pilot)r.append(el('p','W5 · '+x.pilot.status+' · Offline QA: '+x.pilot.offlineQa));if(!projectSnapshot.autonomy)r.append(el('small',tr('Élesítés: blokkolva','Release: blocked')));renderAutonomy(r,x);projectStatusList.append(r)}
}
async function refreshProjectStatus(){
 if(!authenticated||!connected||projectLoading||Date.now()<projectNext)return;
 projectLoading=true;const epoch=projectEpoch;
 try{const x=await transport.request('/api/projects');if(epoch!==projectEpoch||!authenticated||!connected)return;
  if(x?.mode==='clean-start'){
   if(x.version!==1||x.productionWrites!==false||x.releaseAuthorized!==false||!Number.isSafeInteger(x.observedAt)||!Array.isArray(x.projects)||x.projects.length!==0||!Array.isArray(x.autonomy)||x.autonomy.length!==0||x.integration!==undefined||x.observer!==undefined)throw Error('CLEAN_START_PROTOCOL_INVALID');
   projectSnapshot=x;projectError=null;return;
  }
  if(x?.version!==1||x.productionWrites!==false||x.releaseAuthorized!==false||!Number.isSafeInteger(x.observedAt)||!Array.isArray(x.projects)||x.projects.length!==2||new Set(x.projects.map(p=>p.requestId)).size!==2||x.projects.some(p=>!['MC-002','MC-003'].includes(p.requestId)||p.releaseAuthorized!==false||p.productionWrites!==false||p.release!=='BLOCKED'||!Number.isSafeInteger(p.files)))throw Error('PROJECT_STATUS_PROTOCOL_INVALID');
  for(const p of x.projects){const q=p.progress;if(q!=null&&(!['M1','M2','M3','M4'].includes(q.phase)||!Number.isInteger(q.generatedBatches)||q.generatedBatches<0||q.generatedBatches>5||q.totalBatches!==5||!['NOT_RUN','PASS','HOLD'].includes(q.m2OfflineQa)||!['NOT_RUN','PASS','HOLD'].includes(q.m3OfflineQa)||q.m4!=='NOT_VERIFIED'||!Array.isArray(q.events)||!Array.isArray(q.releaseBlockers)||[...q.events,...q.releaseBlockers].some(s=>typeof s!=='string'||!/^[A-Z_0-9]{1,100}$/.test(s))))throw Error('PROJECT_PROGRESS_PROTOCOL_INVALID')}
  if(x.autonomy!==undefined&&!validAutonomy(x.autonomy))throw Error('PROJECT_AUTONOMY_PROTOCOL_INVALID');
  if(x.observer!==undefined&&(!['observation-only','development-execution'].includes(x.observer?.mode)||!(x.observer.mode==='development-execution'?['IDLE','HOLD','STALE','UNAVAILABLE','RUNNING','ACTIVE']:['IDLE','HOLD','STALE','UNAVAILABLE']).includes(x.observer.status)||!(x.observer.observedAt===null||Number.isSafeInteger(x.observer.observedAt))))throw Error('PROJECT_OBSERVER_PROTOCOL_INVALID');
  if(x.integration!==undefined&&(!validIntegration(x.integration)||!validAutonomy(x.autonomy)||(!x.integration.activationEnabled&&x.autonomy.some(a=>a.adaptersReady!==false||a.commands.length!==0))||(x.integration.mode==='development-execution'&&x.autonomy.some(a=>a.releaseStage!=='not-started'||a.completedMilestones>4))))throw Error('PROJECT_INTEGRATION_PROTOCOL_INVALID');
  projectSnapshot=x;projectError=null;
 }catch(e){if(epoch===projectEpoch){projectSnapshot=null;projectError=e.message;if(e.status===401||e.status===403){authenticated=false;connected=false;if(e.status===403)remember(false);showLogin()}}}
 finally{projectLoading=false;projectNext=Date.now()+10000;renderProjectStatus()}
}
async function api(path,data){
 try{return await transport.request(path,data)}catch(e){
  if(e.status===401||e.status===403){authenticated=false;connected=false;if(e.status===403)remember(false);showLogin()}
  throw e
 }
}
function showView(name){
 if(!authenticated&&!['home','settingsview'].includes(name))return;
 view=name;login.hidden=authenticated||view!=='home';
 for(const n of ['home','active','draft','projects','history','lapview','testsview','logview','lenaview','settingsview'])$(n+'-view').hidden=n!==name;
 $('create-menu').hidden=true;
 for(const n of document.querySelectorAll('.global-nav button'))n.classList.toggle('selected',n.dataset.view===name||(n.dataset.view==='home'&&['active','lapview','testsview','logview','draft'].includes(name)));
 window.scrollTo(0,0)
}
const message=el('p','','notice');message.id='private-message';message.setAttribute('role','status');document.querySelector('main').prepend(message);
const login=el('section',undefined,'card fields');login.id='private-login';
const loginTitle=el('h2','Oracle motor'),loginNote=el('p','Csatlakozz a saját Tailscale-hálózatodhoz. A vezérlés itt, a SHO Mission Controlban történik.');
const loginBtn=button('Csatlakozás · Tailscale',()=>signIn(true),'primary');
const configBtn=button('Kapcsolat beállítása',()=>showView('settingsview'));
login.append(loginTitle,loginNote,loginBtn,configBtn);document.querySelector('main').prepend(login);
function showLogin(){
 authenticated=false;connected=false;executionReady=false;pilotReady=false;pilotMode=false;missions=[];active=null;selected=null;transport.clear();clearProjectStatus();codexUsage=null;renderUsage();
 $('open-create').disabled=true;
 for(const n of document.querySelectorAll('.global-nav button'))n.disabled=!['home','settingsview'].includes(n.dataset.view);
 showView('home');render()
}
async function signIn(manual=false){
 if(departing||busy||loading||authenticated||(!manual&&(!auto||document.hidden||Date.now()<nextAttempt)))return;
 busy=true;loginBtn.disabled=true;msg('');
 try{
  await api('/api/login',{tailnet:true,personalControl:true});
  authenticated=true;remember(true);restored();login.hidden=true;$('open-create').disabled=true;
  for(const n of document.querySelectorAll('.global-nav button'))n.disabled=false;
  showView('home');busy=false;await refresh()
 }catch(e){if(e.status===403||e.status===409){remember(false);msg(e.message)}else if(auto){defer();reconnectNotice()}else msg(e.message)}
 finally{busy=false;loginBtn.disabled=false;controls()}
}
const selector=el('select');selector.setAttribute('aria-label','Küldetés');
selector.addEventListener('change',()=>{selected=selector.value;approve.checked=false;render()});
const chooser=el('div',undefined,'fields');chooser.append(el('label','Küldetés / Mission'),selector);
const approve=el('input');approve.type='checkbox';approve.style.cssText='width:18px;min-height:18px';
const approveText=el('span','Ellenőriztem a küldetés teljes hatókörét és a teszteket; nincs fizetős kreditfelhasználás.');
const approveLabel=el('label');approveLabel.style.cssText='display:flex;align-items:flex-start;gap:8px';approveLabel.append(approve,approveText);
const start=button('Hatókör lezárása és indítás',()=>command('start'),'primary');start.disabled=true;
const scopePreview=el('pre');scopePreview.style.cssText='white-space:pre-wrap;overflow-wrap:anywhere;max-height:360px;overflow:auto';
const scopeDetails=el('details');scopeDetails.append(el('summary','Jóváhagyandó hatókör / Scope'),scopePreview);
chooser.append(scopeDetails,approveLabel,start);
document.querySelector('.mission-card').append(chooser);
approve.addEventListener('change',controls);
const meter=el('progress');meter.max=1;meter.value=0;meter.style.cssText='width:100%;height:12px;accent-color:#79d3ab';
document.querySelector('.progress-track').replaceChildren(meter);
const controlButtons={pause:document.querySelector('.control-pause'),resume:document.querySelector('.control-resume'),stop:document.querySelector('.control-stop')};
for(const [k,n] of Object.entries(controlButtons))n?.addEventListener('click',()=>command(k));
function controls(){
 const m=current(),fresh=authenticated&&connected&&!!m&&!busy&&!loading;
 $('open-create').disabled=!authenticated||!connected||busy||!executionReady;
 logoutBtn.disabled=busy||loading;
 start.disabled=!((executionReady||pilotReady)&&fresh&&m.status==='queued'&&!active&&approve.checked);
 if(controlButtons.pause)controlButtons.pause.disabled=!(executionReady&&fresh&&m.status==='running'&&!m.control);
 if(controlButtons.resume)controlButtons.resume.disabled=!(executionReady&&fresh&&m.status==='paused'&&!active&&m.approvalExpiresAt>Date.now());
 if(controlButtons.stop)controlButtons.stop.disabled=!(fresh&&['queued','running','paused'].includes(m.status)&&m.control!=='stop');
}
function elapsed(m){return m?.startedAt===null||!m?null:Math.max(0,(m.status==='running'?m.observedAt:m.updatedAt)-m.startedAt)}
function sum(m,k){return m?.receipts.length?m.receipts.reduce((s,r)=>s+r[k],0):null}
async function artifact(m,r,kind){
 try{const a=await api('/api/missions/'+m.id+'/artifact/'+r.step+'/'+kind);const blob=new Blob([a.content],{type:'text/plain;charset=utf-8'}),url=URL.createObjectURL(blob),a0=el('a');a0.href=url;a0.download=(kind==='qa'?'qa-'+r.step+'.json':kind==='original'?'original-':'candidate-')+(kind==='qa'?'':a.target.split('/').pop());document.body.append(a0);a0.click();a0.remove();setTimeout(()=>URL.revokeObjectURL(url),2000)}catch(e){msg(e.message)}
}
function receiptNode(m,r){
 const row=el('div',undefined,'card fields');row.append(el('strong','M'+r.step+' · QA PASS · '+r.target),el('small',r.cases+' '+tr('teszt','tests')+' · '+ms(r.generationMs)+' / '+ms(r.qaMs)),el('small','SHA-256 '+r.sourceSha256));
 const actions=el('div',undefined,'pair');actions.append(button(tr('Forrásjelölt','Candidate'),()=>artifact(m,r,'candidate')),button('QA JSON',()=>artifact(m,r,'qa')));if(r.originalSha256)actions.append(button(tr('Eredeti','Original'),()=>artifact(m,r,'original')));row.append(actions);return row
}
function render(){
 renderUsage();
 const old=selected;
 if(!current())selected=active??missions[0]?.id??null;
 if(selected!==old)approve.checked=false;
 selector.replaceChildren(...(missions.length?missions.map(m=>{const o=el('option',m.scope.name+' · '+status(m));o.value=m.id;return o}):[el('option',tr('Nincs küldetés','No missions'))]));
 if(selected)selector.value=selected;
 const m=current(),total=m?.total??0,done=m?.completed??0;
 set('mc-mission-name',m?.scope.name??tr('Nincs küldetés','No mission'));
 set('mc-connection',connected?tr('Oracle · privát élő kapcsolat','Oracle · private live connection'):tr('Nincs kapcsolat','Disconnected'));
 set('mc-mission-note',m?status(m)+' · '+m.phase+(m.control?' · '+m.control:''):tr('Új fejlesztést hozhatsz létre.','Create a development mission.'));
 meter.max=Math.max(1,total);meter.value=done;set('mc-progress',m?done+'/'+total+' · '+Math.floor(100*done/total)+'%':'—');
 set('mc-elapsed',ms(elapsed(m)));set('mc-lap',lap(elapsed(m)));set('mc-timer-connection',connected?'Oracle':'—');set('mc-development',ms(sum(m,'generationMs')));set('mc-testing',ms(sum(m,'qaMs')));
 set('mc-live-current',m?status(m)+' · '+m.phase:'—');set('mc-live-last',m?new Date(m.updatedAt).toLocaleString(lang==='en'?'en-US':'hu-HU'):'—');set('mc-live-source',m?'Owner-local Oracle · revision '+m.revision:'—');
 set('mc-active-note',connected?tr('Valós szerveroldali küldetések','Real server missions'):tr('Nincs kapcsolat','Disconnected'));
 set('mc-active-elapsed',ms(elapsed(m)));set('mc-active-time',ms(m?.receipts.length?(sum(m,'generationMs')+sum(m,'qaMs')):null));set('mc-active-blocked',m?.reason??'—');
 set('mc-detail-mission',m?.scope.name??'—');set('mc-detail-lap',lap(elapsed(m)));set('mc-detail-development',ms(sum(m,'generationMs')));set('mc-detail-testing',ms(sum(m,'qaMs')));set('mc-detail-active',ms(m?.receipts.length?(sum(m,'generationMs')+sum(m,'qaMs')):null));
 scopePreview.textContent=m?JSON.stringify(m.scope,null,2)+'\nSHA-256 '+m.digest:'—';
 approveLabel.hidden=!m||m.status!=='queued';start.hidden=!m||m.status!=='queued';
 const steps=m?m.scope.tasks.map((t,i)=>{const row=el('div',undefined,'receipt');row.append(el('strong','M'+(i+1)+' · '+t.name+' · '+(i<done?'QA PASS':i===done&&m.status==='running'?tr('Folyamatban','Running'):tr('Várakozik','Waiting'))),el('p',t.target));return row}):[];
 listInto('mc-milestones',steps.length?steps:[el('p','—','empty-note')]);
 listInto('mc-status-blockers',[el('p',m?.reason??'—')]);
 for(const target of ['mc-events','mc-timeline','mc-status-tests','mc-status-log'])listInto(target,m?m.receipts.map(r=>receiptNode(m,r)):[el('p','—','empty-note')]);
 listInto('mc-status-list',missions.map(j=>{const b=button(j.scope.name+' · '+status(j)+' · '+j.completed+'/'+j.total,()=>{selected=j.id;approve.checked=false;showView('home');render()},'entry');return b}));
 listInto('mc-history-events',missions.filter(j=>['completed','blocked','stopped'].includes(j.status)).map(j=>button(j.scope.name+' · '+status(j),()=>{selected=j.id;approve.checked=false;showView('home');render()},'entry')));
 listInto('mc-project-list',[...new Set(missions.map(j=>j.scope.project))].map(p=>el('p',p,'card')));
 controls();renderProjectStatus();
}
async function refresh(){if(departing||!authenticated||busy||loading)return;loading=true;controls();try{const d=await api('/api/missions');if(!Array.isArray(d.missions)||d.mode!=='personal-self-hosted'||d.productionWrites!==false)throw Error('CONTROL_PROTOCOL_INVALID');const wasConnected=connected;missions=d.missions;active=d.active;codexUsage=d.codexUsage??null;pilotMode=d.pilotMode===true;pilotReady=pilotMode&&d.pilotReady===true;executionReady=!pilotMode&&d.executionReady===true;connected=true;restored();render();void refreshProjectStatus();if(!wasConnected)msg('')}catch(e){connected=false;executionReady=false;pilotReady=false;pilotMode=false;missions=[];active=null;codexUsage=null;approve.checked=false;clearProjectStatus();defer();render();if(auto)reconnectNotice();else msg(e.message);set('mc-connection',tr('Kapcsolat megszakadt','Disconnected'));set('mc-timer-connection','—')}finally{loading=false;controls()}}
function reconnect(){if(departing||document.hidden||busy||loading||Date.now()<nextAttempt)return;if(authenticated)void refresh();else if(auto)void signIn()}

async function command(action){
 if(busy||loading||!connected||!current()||(action==='start'&&!executionReady&&!pilotReady)||(['pause','resume'].includes(action)&&!executionReady))return;const m=current();if(action==='start'&&!approve.checked)return;
 busy=true;controls();try{await api('/api/missions/'+m.id+'/command',{action,revision:m.revision,...(action==='start'?{approval:{planOnly:true,digest:m.digest}}:{})});approve.checked=false;msg('')}catch(e){msg(e.message)}finally{busy=false;await refresh()}
}
const form=$('mission'),taskList=$('milestones');
function addTask(){
 if(tasks.length>=6)return;
 const item=el('div',undefined,'card fields'),f={};
 function field(key,label,placeholder,area=false){
  const l=el('label',label),n=el(area?'textarea':'input');n.placeholder=placeholder;n.required=true;l.append(n);item.append(l);f[key]=n
 }
 field('name',tr('Mérföldkő neve','Milestone name'),'M1');
 field('target',tr('Célfájl (.mjs)','Target file (.mjs)'),'sh9/…/module.mjs');
 const mode=el('select');for(const [value,title] of [['create','Új fájl / New file'],['edit','Meglévő fájl / Edit pinned file']]){const o=el('option',title);o.value=value;mode.append(o)}const ml=el('label',tr('Művelet','Operation'));ml.append(mode);item.append(ml);f.mode=mode;
 field('baseCommit','Git commit SHA (edit only)','40 karakter');f.baseCommit.required=false;f.baseCommit.parentElement.hidden=true;mode.addEventListener('change',()=>{f.baseCommit.parentElement.hidden=mode.value!=='edit';f.baseCommit.required=mode.value==='edit'});
 field('exportName',tr('Exportált függvény','Named export'),'solve');
 field('brief',tr('Pontos fejlesztési követelmény','Development requirements'),'Egy JSON bemenet; szinkron, tiszta függvény.',true);
 field('cases',tr('Független elfogadási tesztek (JSON, 3–24)','Independent tests (JSON, 3–24)'),'[{"input":1,"throws":false,"expected":2},{"input":2,"throws":false,"expected":3},{"input":null,"throws":true}]',true);
 item.append(button(tr('Mérföldkő törlése','Remove milestone'),()=>{tasks=tasks.filter(x=>x!==f);item.remove()}));tasks.push(f);taskList.append(item);
}
taskList.replaceChildren();$('add').disabled=false;$('add').addEventListener('click',addTask);addTask();
$('engine-details').hidden=true;
$('criteria').parentElement.hidden=true;$('instructions').parentElement.hidden=true;
$('review').disabled=false;$('review').textContent=tr('Küldetés mentése ellenőrzésre','Save mission for approval');
const bottom=form.querySelector('.bottom');for(const node of bottom.querySelectorAll('button[type="button"],span[data-i18n="startBlocked"]'))node.hidden=true;
form.addEventListener('submit',async e=>{
 e.preventDefault();if(busy||!authenticated||!connected||!executionReady)return;
 try{
  const draft={project:$('project').value,name:$('name').value,objective:$('objective').value,inScope:$('scope').value,outOfScope:$('excluded').value,tasks:tasks.map(f=>({name:f.name.value,target:f.target.value,mode:f.mode.value,baseCommit:f.baseCommit.value,exportName:f.exportName.value,brief:f.brief.value,cases:JSON.parse(f.cases.value)}))};
  busy=true;const m=await api('/api/missions',draft);selected=m.id;approve.checked=false;showView('home');msg(tr('Küldetés mentve. Ellenőrizd a hatókört és indítsd.','Mission saved. Review scope and start.'));
 }catch(e){msg(e.message);set('result',e.message)}finally{busy=false;await refresh()}
});
$('scope-details').open=true;$('milestone-details').open=true;
$('open-create').addEventListener('click',()=>{showView('draft');if(!$('project').value)$('project').value='SHO';set('draft-kind',tr('JavaScript forráskód','JavaScript source code'))});
for(const n of document.querySelectorAll('[data-view]'))n.addEventListener('click',()=>{const v=n.dataset.view;showView(['improve','create'].includes(v)?'draft':v)});
$('return-draft')?.addEventListener('click',()=>showView('draft'));
// Native SHO back navigation is preserved by native-navigation.mjs.
for(const id of ['registry-add','registry-save','mc-chat-save','mc-chat-clear'])if($(id))$(id).disabled=true;
const settings=$('settingsview-view'),privateSettings=el('section',undefined,'card fields');
const privateTitle=el('h2','Oracle munkamenet');
const logoutBtn=button('Kijelentkezés',async()=>{if(busy||loading)return;remember(false);busy=true;try{if(authenticated)await api('/api/logout',{})}catch(e){msg(e.message)}finally{busy=false;showLogin()}});
privateSettings.append(privateTitle,logoutBtn);settings.prepend(privateSettings);
function language(next){lang=next==='en'?'en':'hu';document.documentElement.lang=lang;$('language').value=lang;try{localStorage.setItem('sho-mission-control-language',lang)}catch{}applyLanguage(document,lang);loginTitle.textContent=tr('Oracle motor','Oracle runtime');loginNote.textContent=tr('Csatlakozz a saját Tailscale-hálózatodhoz. A vezérlés itt, a SHO Mission Controlban történik.','Connect to your own Tailscale network. Control stays in SHO Mission Control.');loginBtn.textContent=tr('Csatlakozás · Tailscale','Connect · Tailscale');configBtn.textContent=tr('Kapcsolat beállítása','Connection settings');privateTitle.textContent=tr('Oracle munkamenet','Oracle session');logoutBtn.textContent=tr('Kijelentkezés','Sign out');$('review').textContent=tr('Küldetés mentése ellenőrzésre','Save mission for approval');for(const [key,hu,en] of [['intro','Személyes Oracle runtime · szerveroldali mentés','Personal Oracle runtime · server-side persistence'],['disconnected','Codex · privát motor','Codex · private engine'],['govHelp','Pontos jóváhagyott scope, mérföldkövenként önálló QA. Nincs automatikus élesítés.','Exact approved scope, independent QA per milestone. No automatic deployment.'],['previewHelp','A küldetés mentése után a szerveren rögzített hatókör ellenőrizhető.','After saving, review the scope stored on your server.'],['milestoneHelp','Minden mérföldkő egy külön forrásjelölt és 3–24 független teszt.','Each milestone produces a separate source candidate and 3–24 independent tests.'],['registryNote','A projektnevek a mentett küldetésekből származnak. A szolgáltatói írási jogosultság nem aktív.','Projects come from saved missions. Provider write permissions are not active.']])for(const n of document.querySelectorAll('[data-i18n="'+key+'"]'))n.textContent=tr(hu,en);approveText.textContent=tr('Ellenőriztem a teljes hatókört és a független teszteket; nincs fizetős kreditfelhasználás.','I reviewed the scope and independent tests; no paid credit spending.');start.textContent=tr('Hatókör lezárása és indítás','Approve scope and start');for(const n of document.querySelectorAll('[data-i18n="alpha"]'))n.textContent='SHO MISSION CONTROL · Oracle';set('engine-status','Codex · owner-local');render()}
$('language').addEventListener('change',()=>language($('language').value));
language(lang);showLogin();
setInterval(()=>{renderUsage();reconnect()},2000);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)reconnect()});
window.addEventListener('online',()=>{nextAttempt=0;reconnect()});
window.addEventListener('pagehide',event=>{
 departing=true;connected=false;codexUsage=null;renderUsage();approve.checked=false;clearProjectStatus();controls();
 // A BFCache return keeps the in-memory token; real navigation revokes it
 // best-effort. No credential is written to storage.
 if(!event.persisted){transport.release();authenticated=false}
});
window.addEventListener('pageshow',()=>{departing=false;nextAttempt=0;reconnect()});
reconnect();
