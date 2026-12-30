// Private mode only. Uses existing Mission Control DOM/CSS and real server receipts.
import {applyLanguage} from './i18n.mjs';
import {createUsageGauge} from './codex-plan-gauge.mjs';
const $=id=>document.getElementById(id);
const el=(tag,txt,cls)=>{const n=document.createElement(tag);if(txt!==undefined)n.textContent=txt;if(cls)n.className=cls;return n};
const button=(txt,fn,cls)=>{const n=el('button',txt,cls);n.type='button';n.addEventListener('click',fn);return n};
let lang='hu',theme='silver',missions=[],selected=null,active=null,busy=false,loading=false,authenticated=false,view='home',tasks=[],executionReady=false,pilotReady=false;
const tr=(hu,en)=>lang==='en'?en:hu;
const msg=(s)=>{$('private-message').textContent=s};
const stateNames={queued:['TERVEZET','QUEUED'],running:['FUT','RUNNING'],paused:['SZÜNETEL','PAUSED'],completed:['KÉSZ · FELÜLVIZSGÁLAT','COMPLETED · REVIEW'],blocked:['ELAKADT','BLOCKED'],stopped:['LEÁLLÍTVA','STOPPED']};
const status=m=>m?tr(...(stateNames[m.status]??[m.status,m.status])):'—';
const ms=n=>Number.isSafeInteger(n)&&n>=0?(n/1000).toFixed(3)+' '+tr('mp','s'):'—';
const lap=n=>{if(!Number.isSafeInteger(n)||n<0)return '--:--:--.---';const p=(v,w=2)=>String(v).padStart(w,'0');return p(Math.floor(n/3600000))+':'+p(Math.floor(n/60000)%60)+':'+p(Math.floor(n/1000)%60)+'.'+p(n%1000,3)};
function set(id,txt){if($(id))$(id).textContent=txt}
function listInto(id,nodes){if($(id))$(id).replaceChildren(...nodes)}
const current=()=>missions.find(m=>m.id===selected)??null;
const usageGauge=createUsageGauge(document);let codexUsage=null;
document.querySelector('.mission-card .section-head').after(usageGauge.root);
function renderUsage(){usageGauge.root.hidden=!authenticated;usageGauge.update(authenticated?codexUsage:null,{lang});}
async function api(path,data){
 const r=await fetch(path,{method:data?'POST':'GET',headers:data?{'content-type':'application/json'}:{},...(data?{body:JSON.stringify(data)}:{}),cache:'no-store',credentials:'same-origin'});
 const result=await r.json();if(!r.ok){if(r.status===401){authenticated=false;showLogin()}throw Error(result.error||'REQUEST_FAILED')}return result
}
function showView(name){
 if(!authenticated)return;
 if(name==='draft'&&!executionReady){msg(tr('Új Codex-motor elfogadása függőben.','New Codex engine acceptance pending.'));return;}
 view=name;
 for(const n of ['home','active','draft','projects','history','lapview','testsview','logview','lenaview','settingsview'])$(n+'-view').hidden=n!==name;
 $('create-menu').hidden=true;
 for(const n of document.querySelectorAll('.global-nav button'))n.classList.toggle('selected',n.dataset.view===name||(n.dataset.view==='home'&&['active','lapview','testsview','logview','draft'].includes(name)));
 window.scrollTo(0,0)
}
const message=el('p','','notice');message.id='private-message';message.setAttribute('role','status');document.querySelector('main').prepend(message);
const login=el('section',undefined,'card fields');login.id='private-login';
const loginTitle=el('h2','Személyes Mission Control'),loginNote=el('p','Privát Oracle runtime. Indítsd a tulajdonosi SSH launchert; a belépőjegy egyszer használatos.');
const loginKey=el('input');loginKey.type='password';loginKey.autocomplete='off';loginKey.placeholder='Egyszer használatos belépőjegy';
const tailnetMode=!!document.querySelector('meta[name="sho-mc-tailnet"]');
const loginBtn=button(tailnetMode?'Belépés · Tailscale':'Belépés',()=>signIn(tailnetMode?null:loginKey.value),'primary');
if(tailnetMode){loginKey.hidden=true;loginNote.textContent='Privát Oracle runtime · a saját Tailscale-fiókoddal azonosított kapcsolat.';}
login.append(loginTitle,loginNote,loginKey,loginBtn);document.querySelector('main').prepend(login);
function showLogin(){executionReady=false;pilotReady=false;codexUsage=null;renderUsage();login.hidden=false;for(const n of document.querySelectorAll('main > section:not(#private-login)'))n.hidden=true;for(const n of document.querySelectorAll('.global-nav button'))n.disabled=true}
async function signIn(ticket){
 if(!ticket&&!tailnetMode)return;
 try{await api('/api/login',tailnetMode?{tailnet:true}:{ticket});loginKey.value='';authenticated=true;login.hidden=true;for(const n of document.querySelectorAll('.global-nav button'))n.disabled=false;showView('home');await refresh();if(authenticated)msg('')}
 catch(e){msg(e.message)}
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
 const m=current(),fresh=authenticated&&!!m&&!busy&&!loading;
 $('open-create').disabled=!authenticated||!executionReady||busy||loading;$('review').disabled=!authenticated||!executionReady||busy||loading;
 start.disabled=!((executionReady||pilotReady)&&fresh&&m.status==='queued'&&!active&&approve.checked);
 if(controlButtons.pause)controlButtons.pause.disabled=!(fresh&&m.status==='running'&&!m.control);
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
 set('mc-connection',authenticated?tr('Oracle · privát élő kapcsolat','Oracle · private live connection'):tr('Nincs kapcsolat','Disconnected'));
 set('mc-mission-note',m?status(m)+' · '+m.phase+(m.control?' · '+m.control:''):tr('Új fejlesztést hozhatsz létre.','Create a development mission.'));
 meter.max=Math.max(1,total);meter.value=done;set('mc-progress',m?done+'/'+total+' · '+Math.floor(100*done/total)+'%':'—');
 set('mc-elapsed',ms(elapsed(m)));set('mc-lap',lap(elapsed(m)));set('mc-timer-connection',authenticated?'Oracle':'—');set('mc-development',ms(sum(m,'generationMs')));set('mc-testing',ms(sum(m,'qaMs')));
 set('mc-live-current',m?status(m)+' · '+m.phase:'—');set('mc-live-last',m?new Date(m.updatedAt).toLocaleString(lang==='en'?'en-US':'hu-HU'):'—');set('mc-live-source',m?'Owner-local Oracle · revision '+m.revision:'—');
 set('mc-active-note',authenticated?tr('Valós szerveroldali küldetések','Real server missions'):tr('Nincs kapcsolat','Disconnected'));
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
 controls();
}
async function refresh(){if(!authenticated||busy||loading)return;loading=true;controls();try{const d=await api('/api/missions');missions=d.missions;active=d.active;codexUsage=d.codexUsage??null;executionReady=d.executionReady===true;pilotReady=d.pilotMode===true&&d.pilotReady===true;render()}catch(e){msg(e.message);missions=[];active=null;codexUsage=null;executionReady=false;pilotReady=false;render();set('mc-connection',tr('Kapcsolat megszakadt','Disconnected'));set('mc-timer-connection','—')}finally{loading=false;controls()}}
async function command(action){
 if(busy||loading||!current()||(action==='start'&&!executionReady&&!pilotReady)||(action==='resume'&&!executionReady))return;const m=current();if(action==='start'&&!approve.checked)return;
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
 e.preventDefault();if(busy||!authenticated||!executionReady)return;
 try{
  const draft={project:$('project').value,name:$('name').value,objective:$('objective').value,inScope:$('scope').value,outOfScope:$('excluded').value,tasks:tasks.map(f=>({name:f.name.value,target:f.target.value,mode:f.mode.value,baseCommit:f.baseCommit.value,exportName:f.exportName.value,brief:f.brief.value,cases:JSON.parse(f.cases.value)}))};
  busy=true;const m=await api('/api/missions',draft);selected=m.id;approve.checked=false;showView('home');msg(tr('Küldetés mentve. Ellenőrizd a hatókört és indítsd.','Mission saved. Review scope and start.'));
 }catch(e){msg(e.message);set('result',e.message)}finally{busy=false;await refresh()}
});
$('scope-details').open=true;$('milestone-details').open=true;
$('open-create').addEventListener('click',()=>{showView('draft');if(!$('project').value)$('project').value='SHO';set('draft-kind',tr('JavaScript forráskód','JavaScript source code'))});
for(const n of document.querySelectorAll('[data-view]'))n.addEventListener('click',()=>{const v=n.dataset.view;showView(['improve','create'].includes(v)?'draft':v)});
$('return-draft')?.addEventListener('click',()=>showView('draft'));
const back=document.querySelector('.global-nav a');if(back)back.href='/';
for(const id of ['registry-add','registry-save','mc-chat-save','mc-chat-clear'])if($(id))$(id).disabled=true;
const settings=$('settingsview-view');const privateSettings=el('section',undefined,'card fields');const themeSelect=el('select');for(const [v,t] of [['silver','Silver / Platinum'],['rose','Rosegold']]){const o=el('option',t);o.value=v;themeSelect.append(o)}themeSelect.addEventListener('change',()=>{theme=themeSelect.value;document.body.dataset.theme=theme});privateSettings.append(el('h2','Személyes runtime'),themeSelect,button('Kijelentkezés / Sign out',async()=>{try{await api('/api/logout',{});authenticated=false;showLogin();missions=[];active=null}catch(e){msg(e.message)}}));settings.prepend(privateSettings);
function language(next){lang=next==='en'?'en':'hu';document.documentElement.lang=lang;applyLanguage(document,lang);$('review').textContent=tr('Küldetés mentése ellenőrzésre','Save mission for approval');for(const [key,hu,en] of [['intro','Személyes Oracle runtime · szerveroldali mentés','Personal Oracle runtime · server-side persistence'],['disconnected','Codex · privát motor','Codex · private engine'],['govHelp','Pontos jóváhagyott scope, mérföldkövenként önálló QA. Nincs automatikus élesítés.','Exact approved scope, independent QA per milestone. No automatic deployment.'],['previewHelp','A küldetés mentése után a szerveren rögzített hatókör ellenőrizhető.','After saving, review the scope stored on your server.'],['milestoneHelp','Minden mérföldkő egy külön forrásjelölt és 3–24 független teszt.','Each milestone produces a separate source candidate and 3–24 independent tests.'],['registryNote','A projektnevek a mentett küldetésekből származnak. A szolgáltatói írási jogosultság nem aktív.','Projects come from saved missions. Provider write permissions are not active.']])for(const n of document.querySelectorAll('[data-i18n="'+key+'"]'))n.textContent=tr(hu,en);approveText.textContent=tr('Ellenőriztem a teljes hatókört és a független teszteket; nincs fizetős kreditfelhasználás.','I reviewed the scope and independent tests; no paid credit spending.');start.textContent=tr('Hatókör lezárása és indítás','Approve scope and start');for(const n of document.querySelectorAll('[data-i18n="alpha"]'))n.textContent='PERSONAL RUNTIME · Oracle';set('engine-status','Codex · owner-local');render()}
$('language').addEventListener('change',()=>language($('language').value));document.body.dataset.theme=theme;language('hu');
showLogin();
const ticket=location.hash.startsWith('#ticket=')?location.hash.slice(8):null;
history.replaceState(null,'',location.pathname);
if(ticket)await signIn(ticket);
else{try{const d=await api('/api/missions');authenticated=true;missions=d.missions;active=d.active;codexUsage=d.codexUsage??null;executionReady=d.executionReady===true;pilotReady=d.pilotMode===true&&d.pilotReady===true;login.hidden=true;for(const n of document.querySelectorAll('.global-nav button'))n.disabled=false;showView('home');render()}catch{}}
setInterval(()=>{renderUsage();void refresh()},2000);
