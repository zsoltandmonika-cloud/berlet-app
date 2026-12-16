(function(root){
'use strict';
/* HH One v500. Technical connectivity only. Never claim a data-source
   success from a heartbeat or a queued command. Read authenticated Vault
   metadata; do not copy health or app-use content to this UI. */
var ID='hhOneRag500',PANEL='hhOneService500',STYLE='hhOneStyle500';
var REG='/HealthHub/orchestrator/device-registry-v401.json';
var ttl=20*60*1000, refreshEvery=120000;
var state={color:'amber',message:'Ellenőrzésre vár',devices:[],registry:null,connected:false,error:''};
var reading=false,sending=false,lastRead=0,timer=null,initialized=false;
function $id(n){return document.getElementById(n)}
function safeText(s){return String(s==null?'':s)}
function isoAge(s){var ms=Date.parse(s||'');var age=Date.now()-ms;return Number.isFinite(ms)&&age>=0?age:Infinity}
function dt(s){var ms=Date.parse(s||'');return Number.isFinite(ms)?new Date(ms).toLocaleString('hu-HU'):'Nincs adat'}
function idValid(s){return typeof s==='string'&&/^[A-Za-z0-9-]{1,90}$/.test(s)}
function vault(){return root.HH_DROPBOX_VAULT||null}
function connected(){try{var v=vault();return !!(v&&v.connected&&v.connected()&&typeof v.downloadJson==='function')}catch(_){return false}}
function isMain(){return typeof root.hhOrchestratorDevices305==='function'&&typeof root.hhOrchestratorDispatchScope355==='function'}
function classify(reg,devices,cloud){
 if(!cloud)return {color:'red',message:'Felhő nem elérhető',primary:[]};
 if(!reg||reg.schema!=='healthhub.device_registry/1'||!reg.activePhones||
    !Array.isArray(reg.archived))return {color:'amber',message:'Regiszter nem ellenőrizhető',primary:[]};
 var ids=['zsolt','monika'].map(function(p){return reg.activePhones[p]});
 if(ids.some(function(id){return !idValid(id)})||ids[0]===ids[1]){
  return {color:'amber',message:'Telefonok kijelölése szükséges',primary:[]};
 }
 var matches=['zsolt','monika'].map(function(p){
  return (devices||[]).find(function(d){return d&&d.deviceType==='android'&&
   d.activeProfile===p&&d.deviceId===reg.activePhones[p]&&
   !reg.archived.includes(d.deviceId)});
 });
 var count=matches.filter(Boolean).length;
 var fresh=matches.filter(function(d){return d&&isoAge(d.lastSeenAt)<=ttl}).length;
 var failures=matches.some(function(d){return d&&d.status&&['failed','partial','rejected'].includes(d.status.state)&&
   isoAge(d.status.updatedAt)<=24*60*60*1000});
 var inProgress=matches.some(function(d){return d&&d.status&&['pending','running','queued'].includes(d.status.state)&&
   isoAge(d.status.updatedAt)<=24*60*60*1000});
 if(count===2&&fresh===2&&!failures&&!inProgress)
  return {color:'green',message:'Mindkét kijelölt telefon frissen jelentkezett',primary:matches};
 if(count===0)return {color:'red',message:'Nincs ellenőrzött, kijelölt telefon',primary:matches};
 var states=['zsolt','monika'].map(function(owner,i){
  var d=matches[i];return {owner:owner,selected:d,fresh:!!(d&&isoAge(d.lastSeenAt)<=ttl)};
 });
 var problems=states.filter(function(x){return !x.fresh});
 var first=problems[0],ownerName=first&&first.owner==='zsolt'?'Zsolt':'Mónika';
 var alternative=first&&(devices||[]).some(function(d){
  return d&&d.deviceType==='android'&&d.activeProfile===first.owner&&
   d.deviceId!==reg.activePhones[first.owner]&&!reg.archived.includes(d.deviceId)&&
   isoAge(d.lastSeenAt)<=ttl;
 });
 var msg=first?(ownerName+(first.selected?': kijelölt telefonja nem friss':': nincs kijelölt telefonjelentés')+
   (alternative?' · új bejegyzés ellenőrizendő':'')):
   failures?'A kijelölt telefonoknál friss parancshiba van':
   inProgress?'A kijelölt telefonok egyikén művelet folyamatban':'Ellenőrzést igénylő kapcsolat';
 return {color:'amber',message:msg,primary:matches};
}
// Unlike legacy Dropbox entries, these rows originate from authenticated,
// server-verified native heartbeats, with one separate physical ID per owner.
function classifyCentral(rows){
 var valid=Array.isArray(rows)?rows.filter(function(d){
  return d&&['zsolt','monika'].includes(d.profile_key)&&
   /^android-[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(d.device_id||'')&&
   d.verified_at&&d.last_seen_at;
 }):[];
 if(!valid.length)return null;
 var get=function(p){return valid.find(function(d){return d.profile_key===p})};
 var z=get('zsolt'),m=get('monika');
 var fresh=function(d){return !!(d&&d.state==='online'&&isoAge(d.last_seen_at)<=ttl)};
 var okZ=fresh(z),okM=fresh(m);
 var txtZ=okZ?'Zsolt: központilag igazolt':z?'Zsolt: nincs friss jelentés':'Zsolt: nincs hitelesített központi jelentés';
 var txtM=okM?'Mónika: központilag igazolt':m?'Mónika: nincs friss jelentés':'Mónika: nincs hitelesített központi jelentés';
 return {color:okZ&&okM?'green':'amber',message:txtZ+' · '+txtM,verified:valid};
}
function elt(t,cls,parent){var e=document.createElement(t);if(cls)e.className=cls;if(parent)parent.appendChild(e);return e}
function txt(t,value,parent,cls){var e=elt(t,cls,parent);e.textContent=safeText(value);return e}
function styles(){
 if($id(STYLE))return;
 var s=elt('style');s.id=STYLE;s.textContent=
 // On Home the capsule sits in the clear top-left sliver of the hero,
 // above the profile name. Keep Digital Health's busy header unobstructed.
 '#'+ID+'{position:fixed!important;left:calc(9px + env(safe-area-inset-left))!important;right:auto!important;top:calc(7px + env(safe-area-inset-top))!important;bottom:auto!important;z-index:1200!important;min-height:34px;display:flex;align-items:center;gap:7px;padding:7px 11px;border:1px solid rgba(255,255,255,.88);border-radius:999px;background:linear-gradient(125deg,rgba(247,253,255,.89),rgba(255,228,246,.79));-webkit-backdrop-filter:blur(16px) saturate(160%);backdrop-filter:blur(16px) saturate(160%);color:#173e61;font:850 11px/1.1 system-ui,sans-serif;letter-spacing:.055em;box-shadow:0 5px 17px rgba(16,37,70,.20),inset 0 1px 0 rgba(255,255,255,.82);touch-action:manipulation;cursor:pointer;white-space:nowrap}'+
 '#'+ID+'[data-surface="digital"]{top:auto!important;left:auto!important;right:calc(10px + env(safe-area-inset-right))!important;bottom:calc(71px + env(safe-area-inset-bottom))!important}'+
 '#'+ID+':focus-visible{outline:3px solid #4a9fc7;outline-offset:3px}'+
 '#'+ID+' .hhDot{width:10px;height:10px;flex:none;display:inline-block;border-radius:50%;background:#8b929f;box-shadow:0 0 0 2px rgba(255,255,255,.78),0 0 7px rgba(77,92,121,.42)}'+
 '#'+ID+'[data-rag="green"] .hhDot{background:#21ae7a;box-shadow:0 0 0 2px rgba(255,255,255,.85),0 0 9px #19b989}'+
 '#'+ID+'[data-rag="amber"] .hhDot{background:#e3a129;box-shadow:0 0 0 2px rgba(255,255,255,.85),0 0 9px #e3ad41}'+
 '#'+ID+'[data-rag="red"] .hhDot{background:#e25470;box-shadow:0 0 0 2px rgba(255,255,255,.85),0 0 9px #f06885}'+
 '#'+PANEL+'{position:fixed!important;inset:0!important;z-index:2200!important;display:none;align-items:flex-end;justify-content:center;background:#0a192daa;font-family:system-ui,sans-serif;color:#17364c}'+
 '#'+PANEL+'[data-open="1"]{display:flex}'+
 '#'+PANEL+' .hhSheet{width:min(100%,500px);max-height:80dvh;overflow:auto;background:#f8fcff;border:1px solid #b6cbdc;border-radius:20px 20px 0 0;box-shadow:0 0 35px #0006;padding:17px 14px calc(20px + env(safe-area-inset-bottom))}'+
 '#'+PANEL+' h2{font-size:17px!important;color:#17364c!important;margin:0 0 6px!important}'+
 '#'+PANEL+' p{font:400 12px/1.55 system-ui,sans-serif;color:#57718a;margin:8px 0}'+
 '#'+PANEL+' .hhTop{display:flex;justify-content:space-between;gap:9px;align-items:start}'+
 '#'+PANEL+' button,#'+PANEL+' a.hhAction{padding:10px 12px;border-radius:11px;border:1px solid #a8bdcf;background:white;color:#204d72;cursor:pointer;text-decoration:none;font:800 12px system-ui,sans-serif}'+
 '#'+PANEL+' .hhAction{display:inline-block;background:#1e5b86!important;color:white!important}'+
 '#'+PANEL+' button:disabled{opacity:.5;cursor:default}'+
 '#'+PANEL+' .hhLine{background:white;border:1px solid #d8e5ec;border-radius:12px;padding:11px;margin:9px 0}'+
 '#'+PANEL+' .hhLine strong{display:block;font:850 13px system-ui,sans-serif;color:#193c5b}'+
 '#'+PANEL+' .hhLine small{display:block;font:400 11px/1.5 system-ui,sans-serif;color:#60788f;margin-top:3px}'+
 '#'+PANEL+' .hhWarning{color:#8c5433!important}'+
 '#'+PANEL+' .hhActions{display:flex;flex-wrap:wrap;gap:8px;margin:11px 0}'+
 '#'+PANEL+' .hhFeedback{font-weight:750;color:#295c7d;white-space:pre-wrap;overflow-wrap:anywhere}'+
 /* v503: entire issue card is the mobile-friendly one-tap repair target. */
 '#'+PANEL+' .hhOneFixIssueV503{display:block;width:100%;min-height:58px;text-align:left;white-space:normal;background:linear-gradient(130deg,#173957,#302b4b)!important;border:1px solid #b9a2d4!important;color:#f5f9ff!important;touch-action:manipulation;padding:13px;border-radius:13px;cursor:pointer}'+
 '#'+PANEL+' .hhOneFixIssueV503 strong{color:#f7c6ee!important;font-size:13px!important;line-height:1.45!important}'+
 '#'+PANEL+' .hhOneFixIssueV503 small{color:#dfebf7!important;font-size:12px!important;line-height:1.55!important}'+
 '#'+PANEL+' .hhOneFixIssueV503 .hhRepairArrowV503{color:#ffe3f6!important;font-size:13px!important;font-weight:800!important}'+
 '#'+PANEL+' .hhOneFixIssueV503:focus-visible{outline:3px solid #f0b9ea;outline-offset:3px}';
 document.head.appendChild(s);
}
function updateBadge(){
 var b=$id(ID);if(!b)return;
 b.dataset.rag=state.color;
 b.title='HH One · '+state.message+' · Részletek és központi szinkron';
 b.setAttribute('aria-label','HH One kapcsolat: '+state.message+'. Megnyitás');
}
function openPanel(){var p=$id(PANEL);if(!p)return;p.dataset.open='1';$id('hhOneClose500').focus();renderPanel();if(isMain())refresh(true)}
function closePanel(){var p=$id(PANEL);if(!p)return;p.dataset.open='0';$id(ID).focus()}
// One tap jumps directly to the existing fix UI; never starts a sync,
// installs an APK, grants authorization or writes Dropbox metadata.
function repairRoute(id){
 var router=root.HH_ONE_REPAIR_ROUTING_V503;
 return router&&typeof router.resolve==='function'?router.resolve(id):null;
}
function openRepair(id){
 var route=repairRoute(id);if(!route)return false;
 if(!isMain()){root.location.href='../index.html?hhone=service';return true}
 try{
  closePanel();
  var opened=true;
  if(root.healthSectionKind!=='more'){
   if(typeof root.hhAdminGoInlineV745==='function')opened=root.hhAdminGoInlineV745();
   else if(typeof root.openHealthSection==='function')root.openHealthSection('more');
   else opened=false;
  }
  if(!opened)throw Error('Admin navigáció nem elérhető');
  var tries=0;
  function go(){
   if(root.healthSectionKind==='more'&&root.HH_ADMIN_MOBILE_V748&&
      typeof root.HH_ADMIN_MOBILE_V748.openTarget==='function'&&
      root.HH_ADMIN_MOBILE_V748.openTarget(route.group,route.target))return;
   if(++tries<16){root.setTimeout(go,160);return}
   state.feedback='A célpanel még nem elérhető. Nyisd meg az Admin kategóriáit.';
   // Keep user in Admin, and do not claim any repair succeeded.
  }
  root.setTimeout(go,130);
  return true;
 }catch(e){state.feedback='Navigációs hiba: '+safeText(e.message||e);
  openPanel();return false}
}
function issueCard(parent,id,label,details){
 var r=repairRoute(id);
 if(!r)return null;
 var button=elt('button','hhLine hhOneFixIssueV503',parent);button.type='button';
 button.setAttribute('aria-label',label+' · '+r.label);
 txt('strong',label,button);
 if(details)txt('small',details,button);
 txt('small','↗ '+r.label+' · 1 koppintás',button,'hhRepairArrowV503');
 button.addEventListener('click',function(){openRepair(id)});
 return button;
}
function renderCentralPanel(area){
 txt('p','☁️ Hitelesített, közös eszközregiszter. Egy másik Dropbox-fiók hiányzó vagy elavult bejegyzése nem a Samsung telefon hibája.',area);
 txt('p','Állapot: '+state.message,area,state.color==='red'?'hhWarning':'');
 ['zsolt','monika'].forEach(function(p){
  var name=p==='zsolt'?'💙 Zsolt':'🩷 Mónika',row=state.centralRows.find(function(x){return x.profile_key===p});
  var box=elt('div','hhLine',area);
  if(!row){
   txt('strong',name+' · Hitelesített állapot ellenőrzésre vár',box);
   txt('small','Nincs még hitelesített központi telefonjelentés. Ez önmagában nem telefonhiba.',box);
   return;
  }
  var fresh=row.state==='online'&&isoAge(row.last_seen_at)<=ttl;
  txt('strong',name+' · '+(fresh?'✅ Hitelesítve':'🟠 Párosítva · nincs friss jelentés'),box);
  txt('small','Natív azonosító: …'+safeText(row.device_id).slice(-12)+' · HH ONE '+safeText(row.build||'?'),box);
  txt('small','Utolsó hitelesített jelentés: '+dt(row.last_seen_at),box);
  // A genuine warning is shown only if the exact central phone ID also
  // reported a recent issue via its native Dropbox diagnostic feed.
  var native=state.devices.find(function(d){return d&&d.deviceType==='android'&&
   d.activeProfile===p&&d.deviceId===row.device_id});
  if(!native)return;
  var job=native.status||{};
  if(['failed','partial','rejected'].includes(job.state)&&isoAge(job.updatedAt)<=86400000)
   issueCard(box,'OPS-COMMAND-'+p,'⚠ Friss parancshiba az igazolt telefonon','Részletek ellenőrzése az Adminban.');
  if(native.otaLastError&&isoAge(native.otaLastCheckedAt)<=86400000)
   issueCard(box,'DEV-ONE-AGENT','⚠ Friss OTA-hiba',safeText(native.otaLastError).slice(0,140));
  if(native.lastHealthError&&isoAge(native.lastHealthAttemptAt)<=86400000)
   issueCard(box,'OPS-COMMAND-'+p,'⚠ Friss Health Connect-hiba',safeText(native.lastHealthError).slice(0,140));
 });
 txt('p','A központi kapcsolat hitelesítése nem bizonyítja automatikusan az egészségügyi, GPS- vagy akkumulátoradatok szinkronját.',area);
 var actions=elt('div','hhActions',area);
 var b=elt('button','',actions);b.type='button';
 b.textContent=reading?'Ellenőrzés…':'↻ Közös állapot frissítése';b.disabled=reading;
 b.addEventListener('click',function(){refresh(true)});
 if(!state.connected)txt('small','A régi Dropbox-kapcsolat külön kezelendő. A központilag igazolt telefonazonosító ettől nem válik hibássá.',area);
}
// A deep link may only focus the selected device. A URL never sends a command.
function selectedGps(){
 var p=new URL(root.location.href).searchParams.get('ccgps');
 return ['zsolt','monika'].includes(p)?p:null;
}
function gpsEligible(p,id){
 var dev=(state.devices||[]).find(function(a){return a.deviceId===id&&a.activeProfile===p&&a.deviceType==='android'});
 var row=(state.centralRows||[]).find(function(a){return a.profile_key===p&&a.device_id===id&&a.verified_at});
 return !!(state.source==='central'&&row&&row.state==='online'&&isoAge(row.last_seen_at)<=ttl&&
  state.connected&&state.registry?.activePhones?.[p]===id&&Array.isArray(state.registry.archived)&&
  !state.registry.archived.includes(id)&&dev&&isoAge(dev.lastSeenAt)<=ttl&&dev.remoteAdminAllowed===true&&
  dev.familyGuardGpsAutoRestarts===true&&dev.familyGuardBackgroundPermission===true&&
  Number(dev.buildCode)>=38&&Array.isArray(dev.capabilities)&&dev.capabilities.includes('gps_repair'));
}
function focusedGps(area){
 var p=selectedGps();if(!p)return;
 var id=state.registry?.activePhones?.[p];
 var dev=(state.devices||[]).find(function(a){return a.deviceId===id&&a.activeProfile===p});
 txt('strong',(p==='monika'?'Mónika':'Zsolt')+' · GPS helyreállítás',area);
 if(state.feedback)txt('p',state.feedback,area);
 if(reading||sending){txt('small','Ellenőrzés folyamatban…',area);return}
 if(!gpsEligible(p,id)){
  txt('p','A javítás nem indítható. Ellenőrizd a friss telefonjelentést, a párosítást, a Dropboxot és a telefonon adott engedélyeket.',area,'hhWarning');
 }else{
  txt('small','Legutóbbi helymérés · '+dt(dev.smartLocationLastFixAt)+' / Feltöltés · '+dt(dev.familyGuardLastUploadedAt),area);
  var btn=elt('button','',area);btn.type='button';btn.textContent='GPS javítása · '+(p==='monika'?'Mónika':'Zsolt');
  btn.addEventListener('click',function(){if(!reading&&!sending)sendRemote(p,id,'gps_repair')});
 }
 var check=elt('button','',area);check.type='button';check.textContent='Állapot újraellenőrzése';
 check.addEventListener('click',function(){refresh(true)});
}
function renderPanel(){
 var area=$id('hhOneBody500');if(!area)return;
 area.replaceChildren();
 focusedGps(area);
 txt('p','HH One · Központi eszközkapcsolat és Léna Service Center. A RAG kizárólag a friss kapcsolati jeleket mutatja, NEM igazolja az egészségügyi adatok szinkronját.',area);
  if(state.source==='central'){
   renderCentralPanel(area);
   // Central proof remains the source of identity. A separately connected,
   // matching legacy Dropbox registry only unlocks the EXISTING consented
   // per-phone remote controls; central proof never grants GPS permission.
   if(!state.connected||!state.registry){
    txt('small','A távoli műveletekhez a családi Outlook Dropbox kapcsolat és az egyező telefonregiszter szükséges.',area);
    return;
   }
   txt('strong','🛠️ Távoli műveletek · hitelesített készülékek',area);
  }else txt('p','Állapot: '+state.message,area,state.color==='red'?'hhWarning':'');
 if(state.error)txt('p','Ellenőrzési hiba: '+state.error,area,'hhWarning');
 if(isMain()&&state.color!=='green'){
  // Error status itself is navigable, not just the optional recommendations.
  var primaryId=!state.connected?'OPS-CLOUD':'OPS-REGISTRY';
  issueCard(area,primaryId,'⚠ '+state.message,'A megfelelő javítóbeállításhoz ugrás. Az állapotot nem módosítjuk automatikusan.');
 }
 if(!isMain()){
  txt('p','A különálló Digital Health oldal nem tárol felhő-tokeneket. Élő állapotellenőrzés és központi parancs csak a HealthHub hitelesített főoldalán végezhető.',area);
  var dest=elt('a','hhAction',area);dest.href='../index.html?hhone=service';dest.textContent='Megnyitás a HealthHubban';
  return;
 }
 ['zsolt','monika'].forEach(function(p,i){
  var d=state.registry&&state.registry.activePhones&&Array.isArray(state.registry.archived)&&
   state.devices.find(function(x){
   return x.deviceType==='android'&&x.deviceId===state.registry.activePhones[p]&&x.activeProfile===p&&
    !state.registry.archived.includes(x.deviceId)});
  var line=d?elt('div','hhLine',area):elt('button','hhLine hhOneFixIssueV503',area);
  if(!d){line.type='button';line.setAttribute('aria-label',(p==='zsolt'?'Zsolt':'Mónika')+' telefonja · Eszközregiszter megnyitása');
   line.addEventListener('click',function(){openRepair('OPS-DEVICE-'+p)});
  }
  txt('strong',(p==='zsolt'?'💙 Zsolt':'🩷 Mónika')+' · '+(d?safeText(d.name||'Android'):'Nincs ellenőrzött natív telefonjelentés'),line);
  var freshSelected=d&&isoAge(d.lastSeenAt)<=ttl;
  var alternative=state.registry&&Array.isArray(state.registry.archived)&&state.devices.find(function(x){
   return x&&x.deviceType==='android'&&x.activeProfile===p&&
    x.deviceId!==state.registry.activePhones[p]&&!state.registry.archived.includes(x.deviceId)&&
    isoAge(x.lastSeenAt)<=ttl;
  });
  if(d&&!freshSelected){
   txt('small','🟠 Ez a KIJELÖLT telefon több mint 20 perce nem jelentkezett. '+
    'Nem tekinthető élő kapcsolatnak, még ha régen DONE állapotot kapott is.',line);
  }
  if(alternative){
   // When d is absent, line itself is already a clickable button. Do not nest buttons.
   if(d)issueCard(line,'OPS-CANDIDATE-'+p,'🟣 '+(p==='zsolt'?'Zsolt':'Mónika')+
    ': frissebb Android-bejegyzés ellenőrizhető',
    'Új, de nem kijelölt azonosító: …'+safeText(alternative.deviceId).slice(-11)+
    ' · '+dt(alternative.lastSeenAt)+'. Ellenőrizd a valódi telefont, majd jelöld ki a regiszterben.');
   else txt('small','🟣 Friss, NEM kijelölt Android: …'+
    safeText(alternative.deviceId).slice(-11)+' · '+dt(alternative.lastSeenAt)+
    '. Koppints a kártyára a regiszter megnyitásához.',line);
  }
  if(d){
   txt('small','Utolsó jelentkezés: '+dt(d.lastSeenAt),line);
   txt('small','Utolsó tényleges Health Connect-feltöltés: '+dt(d.lastHealthSyncAt),line);
   txt('small','Parancs: '+safeText(d.status&&d.status.state||'Nincs visszaigazolás')+
    ' · '+dt(d.status&&d.status.updatedAt),line);
   if(d.lastHealthError)txt('small','Health hiba: '+safeText(d.lastHealthError).slice(0,180),line);
   if(Number(d.buildCode)>=34){
    var mode=safeText(d.smartLocationMode||'ismeretlen');
    var provider=safeText(d.smartLocationEngine||'indításra vár');
    var fixAt=d.smartLocationLastFixAt,cloudAt=d.familyGuardLastUploadedAt;
    var result=safeText(d.familyGuardUploadStatus||'még nincs feltöltés');
    txt('small','📍 Smart Location: '+provider+' · '+mode+
      ' · utolsó helymérés: '+(fixAt?dt(fixAt):'nincs'),line);
    txt('small','☁️ Családi felhő: '+result+
      ' · utolsó feltöltés: '+(cloudAt?dt(cloudAt):'nincs'),line);
    if(fixAt&&Date.now()-Date.parse(fixAt)>120000)
      txt('small','⚠ Több mint két perce nincs natív helymérés.',line);
    else if(fixAt&&(!cloudAt||Date.parse(cloudAt)<Date.parse(fixAt)-120000))
      txt('small','⚠ Van helymérés, de nem igazolt friss felhőfeltöltés. Ellenőrizd a Dropboxot és az Eszközregisztert.',line);
   }
   var net=d.networkStatus||{};
   if(net.transport)txt('small','📶 Hálózat: '+safeText(net.transport)+
      ' · internet igazolt: '+(net.internetValidated===true?'igen':net.internetValidated===false?'nem':'ismeretlen'),line);
   if(Number.isInteger(d.batteryPct))txt('small','🔋 Natív akkumulátorjel: '+d.batteryPct+'% (külön tulajdonosi megosztással)',line);
   if(d.gpsLastRecoveryAt)txt('small','🔧 Utolsó GPS self-repair kísérlet: '+dt(d.gpsLastRecoveryAt),line);
   txt('small','Agent verzió: '+safeText(d.build||'ismeretlen')+' · OTA ellenőrzés: '+dt(d.otaLastCheckedAt),line);
   if(d.otaCandidateVersion)txt('small','Elérhető OTA jelölt: '+safeText(d.otaCandidateVersion),line);
   if(d.otaLastError)txt('small','OTA hiba: '+safeText(d.otaLastError).slice(0,150),line);
   if(d.lastHealthError||d.otaLastError||
      (d.status&&['failed','partial','rejected'].includes(d.status.state))){
    var errId=d.otaLastError?'DEV-ONE-AGENT':'OPS-COMMAND-'+p;
    issueCard(line,errId,'⚠ '+(d.otaLastError?'OTA frissítés hibája':'Telefonos szinkron vagy Health Connect hiba'),
     'A meglévő javítási és diagnosztikai panel megnyitása.');
   }
   var st=d.status||{},diag=st.diagnostics;
   if(diag&&st.state==='done'&&Array.isArray(st.scopes)&&st.scopes.includes('diagnostics')){
    var detail=elt('details','',line);
    txt('summary','🩺 Utolsó valódi, telefonról kapott műszaki diagnosztika',detail);
    [['capturedAt','Mintavétel'],['agentVersion','Agent verzió'],
      ['androidSdk','Android API'],['healthConnectAvailable','Health Connect'],
      ['healthReadPermissionCount','HC engedélyek száma'],
      ['backgroundHealthReadGranted','HC háttérengedély'],
      ['scheduledSyncEnabled','Ütemezés BE'],['resilientSyncEnabled','Önjavító sync'],
      ['lastHealthSyncAt','Utolsó sikeres HC sync'],
      ['lastHealthAttemptAt','Utolsó HC kísérlet'],
      ['lastOtaCheckAt','Utolsó OTA ellenőrzés'],
      ['hasDropboxRefreshToken','Dropbox hitelesítés van'],
      ['remoteAdminAllowed','SH9 Remote Admin engedély'],
      ['gpsServiceActive','Natív GPS-szolgáltatás fut'],
      ['gpsContinuousConsent','GPS autostart engedély'],
      ['gpsBackgroundPermission','Háttérhelyzet engedély'],
      ['gpsLastFixAt','GPS utolsó fix'],
      ['gpsLastRecoveryAt','GPS utolsó helyreállítás'],
      ['gpsUploadStatus','Dropbox feltöltés állapota'],
      ['gpsLastUploadedAt','Dropbox utolsó feltöltés'],
      ['batteryPct','Akku megosztott százalék']].forEach(function(entry){
        if(Object.prototype.hasOwnProperty.call(diag,entry[0]))
          txt('small',entry[1]+': '+safeText(diag[entry[0]]).slice(0,95),detail);
      });
    if(Array.isArray(diag.recentAgentEvents)&&diag.recentAgentEvents.length){
      var log=elt('details','',detail);
      txt('summary','📋 Agent műveleti napló · utolsó 24 esemény',log);
      diag.recentAgentEvents.slice(0,24).forEach(function(event){
        if(!event||typeof event!=='object')return;
        var phase=safeText(event.operation||'ismeretlen').slice(0,22);
        var stateLabel=safeText(event.state||'?').slice(0,14);
        var issue=safeText(event.errorClass||'').slice(0,50);
        txt('small',dt(event.at)+' · '+phase+' · '+stateLabel+(issue?' · '+issue:''),log);
      });
      txt('small','A napló műszaki eseménytípusokat tartalmaz, személyes méréseket és alkalmazáselőzményeket nem.',log);
    }
   }
   var buttons=elt('div','hhActions',line);
   var centralOwnerVerified=state.source!=='central'||(state.centralRows||[]).some(function(row){
    return row.profile_key===p&&row.device_id===d.deviceId&&!!row.verified_at;
   });
   var authorized=centralOwnerVerified&&state.connected&&state.registry&&Array.isArray(state.registry.archived)&&
      state.registry.activePhones&&state.registry.activePhones[p]===d.deviceId&&
      !state.registry.archived.includes(d.deviceId);
   var canDiagnose=Number(d.buildCode)>=21&&Array.isArray(d.capabilities)&&
      d.capabilities.includes('diagnostics');
   var canOta=Number(d.buildCode)>=20; // Existing signed 0.14.0 already supports remote OTA check.
   var diagBtn=elt('button','',buttons);diagBtn.type='button';
   diagBtn.textContent='🩺 Távoli DIAG';diagBtn.disabled=!authorized||!canDiagnose||sending||reading;
   diagBtn.title=canDiagnose?'Műszaki állapot lekérése, egészségügyi értékek nélkül':
      'A HH One Connect v0.14.1+ és a telefonos engedélyezés szükséges';
   diagBtn.addEventListener('click',function(){sendRemote(p,d.deviceId,'diagnostics')});
   var otaBtn=elt('button','',buttons);otaBtn.type='button';
   otaBtn.textContent='📦 OTA CHECK';otaBtn.disabled=!authorized||!canOta||sending||reading;
   otaBtn.title='Ellenőrzött frissítés keresése és telefonos értesítés. NEM automatikus telepítés.';
   otaBtn.addEventListener('click',function(){sendRemote(p,d.deviceId,'ota')});
   var adminEnabled=authorized&&Number(d.buildCode)>=38&&Array.isArray(d.capabilities)&&
     ['gps_repair','remote_config','agent_reconcile'].every(function(c){return d.capabilities.includes(c)});
   var adminHead=txt('strong','🛠️ SH9 Remote Administration · natív Agent',line);
   adminHead.style.marginTop='12px';
   var adminSettings=elt('div','hhActions',line);
   var configSelect=elt('select','',adminSettings);
   configSelect.setAttribute('aria-label','Távoli GPS frissítési intervallum');
   [15,30,60].forEach(function(value){
     var option=elt('option','',configSelect);option.value=String(value);option.textContent='GPS '+value+' mp';
   });
   configSelect.value='30';
   configSelect.disabled=!adminEnabled||reading||sending;
   var configBtn=elt('button','',adminSettings);configBtn.type='button';
   configBtn.textContent='⚙ GPS BEÁLLÍTÁS';
   configBtn.disabled=!adminEnabled||reading||sending;
   configBtn.addEventListener('click',function(){
     sendRemote(p,d.deviceId,'remote_config',{gpsIntervalSeconds:Number(configSelect.value)});
   });
   [['gps_repair','🔧 GPS SERVICE REPAIR','Csak már jóváhagyott GPS, sem új engedély, sem rejtett helymegosztás'],
    ['agent_reconcile','↻ SH9 AGENT RECONCILE','SH9 háttérütemezések ellenőrzött helyreállítása']]
   .forEach(function(op){
     var b=elt('button','',adminSettings);b.type='button';b.textContent=op[1];
     b.disabled=!adminEnabled||reading||sending;b.title=op[2];
     b.addEventListener('click',function(){sendRemote(p,d.deviceId,op[0])});
   });
   txt('small',adminEnabled?
     'Remote Admin engedélyezett. A távoli parancsot a telefon időzítve fogadja; a PENDING/QUEUED nem sikeres GPS-mérés.':
     'A Remote Adminhoz HH One 0.15.11+ és a telefon tulajdonosának egyszeri engedélye szükséges.',line);
   var familyActions=[
     ['gps_stop','🛑 GPS STOP','Natív GPS leállítás, folytatáshoz új tulajdonosi jóváhagyás'],
     ['gps_resume_request','📍 GPS KÉRÉS','Látható telefonos jóváhagyáskérés, nem kapcsolja be távolról'],
     ['sos_contact_request','🆘 SOS KAPCSOLAT','Látható kapcsolatkérés, nem indít kamerát vagy mikrofont']
   ];
   familyActions.forEach(function(entry){
     var permitted=Number(d.buildCode)>=33&&Array.isArray(d.capabilities)&&d.capabilities.includes(entry[0]);
     var b=elt('button','',buttons);b.type='button';b.textContent=entry[1];
     b.title=permitted?entry[2]:'HH One 0.15.6+ és telefonos hozzájárulás szükséges';
     b.disabled=!authorized||!permitted||sending||reading;
     b.addEventListener('click',function(){sendRemote(p,d.deviceId,entry[0])});
   });
  }else{
   txt('small','A natív HH One jelentést és a v401 Eszközregisztert kell ellenőrizni. Nem jelölünk ki ismeretlen telefont.',line);
   txt('small','↗ Telefon kijelölésének ellenőrzése · 1 koppintás',line,'hhRepairArrowV503');
  }
 });
 var intelligence=root.HH_ONE_SERVICE_INTELLIGENCE_V501;
 if(intelligence&&typeof intelligence.recommend==='function'){
  var ops=null;
  try{ops=typeof root.hhAiImprovementRead300==='function'?
    root.hhAiImprovementRead300().health:null}catch(_){}
  var advice=intelligence.recommend({cloud:state.connected,registry:state.registry,
    devices:state.devices,opsHealth:ops,nowMs:Date.now()});
  var heading=elt('div','hhLine',area);
  txt('strong','🧠 HH Service Intelligence · működési és fejlesztési javaslatok',heading);
  txt('small','Valós technikai jelek + Level 3 helyi telemetria, forrás és javasolt intézkedés. Nem automatikus javítás.',heading);
  advice.forEach(function(a){
   // Entire supported advisory is clickable with pointer, keyboard, or touch.
   var mapped=repairRoute(a.id),box=mapped?
      elt('button','hhLine hhOneFixIssueV503',area):elt('div','hhLine',area);
   if(mapped){
    box.type='button';
    box.setAttribute('aria-label',a.title+' · '+mapped.label);
    box.addEventListener('click',function(){openRepair(a.id)});
   }
   txt('strong',a.kind+' · '+a.title+' · '+a.priority,box);
   txt('small','Megfigyelés: '+a.evidence,box);
   txt('small','Javaslat: '+a.proposal,box);
   txt('small',a.status,box);
   if(mapped)txt('small','↗ '+mapped.label+' · 1 koppintás',box,'hhRepairArrowV503');
  });
  txt('p','Részletes trendek és wishlist: Admin → AI Improvement Center (v300). A javítás menete: jóváhagyás → biztonsági mentés → teszt → élesítés → visszamérés.',area);
 }else{
  txt('p','Service Intelligence javaslatmotor még nem töltődött be; nincs kitalált diagnózis.',area);
 }
 var actions=elt('div','hhActions',area);
 var refreshButton=elt('button','',actions);refreshButton.type='button';refreshButton.textContent=reading?'Ellenőrzés…':'↻ Friss állapot';refreshButton.disabled=reading;
 refreshButton.addEventListener('click',function(){refresh(true)});
 var syncButton=elt('button','hhAction',actions);syncButton.type='button';
 syncButton.textContent='↻ Health + Activity SYNC · kijelölt telefonok';
 var r=state.registry,selected=Array.isArray(r&&r.archived)?classify(r,state.devices,state.connected).primary:[];
 syncButton.disabled=reading||sending||!state.connected||selected.length!==2||selected.some(function(d){return !d});
 syncButton.addEventListener('click',sendSync);
 txt('p','A SYNC kérést a regisztrált telefonok sorába helyezi. Az offline készülék később reagálhat. A jelenlegi Connect NEM tudja még a Digital Wellbeing gyűjtését távolról indítani; a Sleep és egyéb adatfrissességet külön kell ellenőrizni.',area);
 var f=txt('p',state.feedback||'',area,'hhFeedback');f.id='hhOneFeedback500';
}
async function refresh(force){
 if(!isMain()){state={color:'amber',message:'Megnyitás a központban',devices:[],registry:null,connected:false,error:''};updateBadge();if($id(PANEL)?.dataset.open==='1')renderPanel();return}
 if(reading||(!force&&Date.now()-lastRead<refreshEvery))return;
 reading=true;lastRead=Date.now();
 try{
  var center=root.HH_FAMILY_DEVICE_CENTRAL_V1;
  if(center&&typeof center.refresh==='function'){
   try{await center.refresh()}catch(_){}
   var nativeProof=classifyCentral(center.devices?.()||[]);
   if(nativeProof){
    var matched=[],matchedRegistry=null;
    if(connected()){
     try{
      var sources=await Promise.all([
       root.hhOrchestratorDevices305(),vault().downloadJson(REG)
      ]);
      matched=Array.isArray(sources[0])?sources[0]:[];
      var r=sources[1];
      // Reject malformed or conflicting Dropbox bindings. Every selected
      // phone must be the exact independently verified central device.
      if(r?.schema==='healthhub.device_registry/1'&&r.activePhones&&
          Array.isArray(r.archived)&&
          ['zsolt','monika'].every(function(profile){
           var id=r.activePhones[profile];
           return idValid(id)&&!r.archived.includes(id)&&
            nativeProof.verified.some(function(row){
             return row.profile_key===profile&&row.device_id===id&&!!row.verified_at;
            });
          })&&r.activePhones.zsolt!==r.activePhones.monika)
       matchedRegistry=r;
     }catch(_){matched=[];matchedRegistry=null}
    }
    var failed=(matched||[]).some(function(d){
     return nativeProof.verified.some(function(v){return v.profile_key===d.activeProfile&&v.device_id===d.deviceId})&&
      d.status&&['failed','partial','rejected'].includes(d.status.state)&&
      isoAge(d.status.updatedAt)<=86400000;
    });
    state={color:failed?'amber':nativeProof.color,
      message:nativeProof.message+(failed?' · friss parancshiba ellenőrizendő':''),
      source:'central',centralRows:nativeProof.verified,devices:matched||[],
      registry:matchedRegistry,connected:connected(),error:'',feedback:state.feedback||''};
    return;
   }
   // An unpaired or logged-out central view is UNKNOWN, not proof of a
   // broken phone. Keep legacy Dropbox account status separate from identity.
   state={color:'amber',
    message:'Közös telefonregiszter: hitelesített állapot ellenőrzésre vár',
    source:'central',centralRows:[],devices:[],registry:null,
    connected:connected(),error:'',feedback:state.feedback||''};
   return;
  }
  if(!connected()){
   state={color:'red',message:'Dropbox Vault nincs csatlakoztatva',devices:[],registry:null,connected:false,error:''};
  }else{
   var v=vault(),data=await Promise.all([v.downloadJson(REG),root.hhOrchestratorDevices305()]);
   var reg=data[0],devices=data[1];
   var c=classify(reg,devices,true);
   state={color:c.color,message:c.message,registry:reg,devices:devices,connected:true,error:'',feedback:state.feedback||''};
  }
 }catch(e){
  state={color:'amber',message:'Kapcsolat nem ellenőrizhető',devices:[],registry:null,connected:connected(),error:safeText(e&&e.message||e).slice(0,170)};
 }finally{reading=false;updateBadge();if($id(PANEL)?.dataset.open==='1')renderPanel()}
}
async function sendRemote(owner,id,kind,options){
 if(sending||!isMain()||
      !['diagnostics','ota','gps_stop','gps_resume_request','sos_contact_request','gps_repair','remote_config','agent_reconcile'].includes(kind)||
      !['zsolt','monika'].includes(owner))return;
 try{
  await refresh(true);
  if(!state.connected||!state.registry||!Array.isArray(state.registry.archived))
    throw Error('Előbb csatlakoztasd a Dropboxot, és ellenőrizd az eszközregisztert.');
  var device=state.devices.find(function(d){return d&&d.deviceId===id&&d.deviceType==='android'&&
     d.activeProfile===owner&&state.registry.activePhones[owner]===id&&
     !state.registry.archived.includes(id)});
  if(!device)throw Error('A telefon nincs a kijelölt fizikai eszközök között.');
  if(state.source==='central'&&!(state.centralRows||[]).some(function(row){
   return row.profile_key===owner&&row.device_id===id&&!!row.verified_at;
  }))throw Error('A telefon központilag igazolt tulajdonosi azonosítója nem egyezik.');
  if(kind==='diagnostics'&&(!Array.isArray(device.capabilities)||
     !device.capabilities.includes('diagnostics')||Number(device.buildCode)<21))
    throw Error('Ehhez a telefonon engedélyezett HH One Connect v0.14.1+ szükséges.');
  if(kind==='ota'&&(!Array.isArray(device.capabilities)||
     !device.capabilities.includes('ota')||Number(device.buildCode)<20))
    throw Error('A készülék nem jelezte az OTA ellenőrzés támogatását.');
  if(['gps_stop','gps_resume_request','sos_contact_request'].includes(kind)&&
     (!Array.isArray(device.capabilities)||!device.capabilities.includes(kind)||Number(device.buildCode)<33))
     throw Error('A telefon még nem engedélyezte ezt a Family Guard műveletet.');
  if(['gps_repair','remote_config','agent_reconcile'].includes(kind)&&
     (!Array.isArray(device.capabilities)||!device.capabilities.includes(kind)||Number(device.buildCode)<38))
    throw Error('SH9 Remote Admin: HH One 0.15.11+ és előzetes telefonos hozzájárulás szükséges.');
  if(kind==='remote_config'&&(!options||!Number.isInteger(options.gpsIntervalSeconds)||
      ![15,30,60].includes(options.gpsIntervalSeconds)))
    throw Error('Érvénytelen GPS-paraméter. Csak 15/30/60 mp.');
  var labels={
     ota:'frissítés ellenőrzését (telepítés NÉLKÜL)',
     diagnostics:'műszaki diagnosztikáját',
     gps_stop:'GPS leállítását, az újraindítási engedély visszavonásával',
     gps_resume_request:'GPS jóváhagyáskérését (NEM indul el távolról)',
     sos_contact_request:'SOS kapcsolatfelvételi kérését (nincs kamera/mikrofon bekapcsolás)',
     gps_repair:'GPS-szolgáltatás helyreállítását a korábban engedélyezett keretek között',
     remote_config:'GPS-intervallum beállítását ('+(options?.gpsIntervalSeconds||'?')+' mp)',
     agent_reconcile:'SH9 natív háttérfeladatok újraütemezését'
  };
  if(kind==='gps_repair'&&selectedGps()&&
    (owner!==selectedGps()||!gpsEligible(owner,id)))throw Error('A kiválasztott telefon vagy az engedélyek megváltoztak.');
  var label=labels[kind];
  if(!root.confirm('Elindítsuk '+(owner==='monika'?'Mónika':'Zsolt')+
     ' kijelölt telefonján a '+label+'? A telefon késve válaszolhat.'))return;
  sending=true;renderPanel();
  var response=kind==='remote_config'?
    await root.hhOrchestratorDispatchScope355(owner,id,kind,options):
    await root.hhOrchestratorDispatchScope355(owner,id,kind);
  state.feedback='Kérés sorban · '+response.commandId+
    '. A telefon visszaigazolásáig NINCS végrehajtási bizonyíték.';
 }catch(e){state.feedback='Nem sikerült: '+safeText(e&&e.message||e)}
 finally{sending=false;renderPanel();root.setTimeout(function(){refresh(true)},3000)}
}
async function sendSync(){
 if(sending||!isMain())return;
 try{
  await refresh(true);
  if(!state.connected)throw Error('Dropbox Vault nem elérhető.');
  var c=classify(state.registry,state.devices,true),phones=c.primary||[];
  if(phones.length!==2||phones.some(function(x){return !x}))
   throw Error('A két fizikai telefon nincs egyértelműen kijelölve. Nyisd meg Admin → Eszközregiszter v401.');
  if(!root.confirm('Health + Activity sync kérést küldünk Zsolt és Mónika kijelölt telefonjára. A parancs várakozhat; ez NEM az összes HH One modul szinkronja. Folytatod?'))return;
  sending=true;renderPanel();
  var x=await root.hhOrchestratorDispatchScope355('all',null,'health');
  state.feedback='✓ Kérés feladva '+x.devices+' telefonhoz. Állapot: VÁRAKOZIK, tényleges végrehajtás még nem igazolt.';
 }catch(e){state.feedback='Nem sikerült elküldeni: '+safeText(e&&e.message||e)}
 finally{sending=false;renderPanel();root.setTimeout(function(){refresh(true)},3000)}
}
function mount(){
 if(initialized)return;
 // The HealthHub bootstrap can retry the source after document.open/write.
 // Never create duplicate floating buttons or panel IDs.
 if(document.getElementById(ID)){initialized=true;return}
 if(!document.body){root.setTimeout(mount,100);return}
 initialized=true;styles();
 var fallback=$id('hhOneFallback501');if(fallback)fallback.remove();
 var b=elt('button');b.id=ID;b.type='button';b.dataset.rag='amber';
 b.dataset.surface=/\/digital-health\//i.test(root.location.pathname||'')?'digital':'main';
 var dot=elt('span','hhDot',b);dot.setAttribute('aria-hidden','true');
 txt('span','HH ONE',b);document.body.appendChild(b);
 var overlay=elt('div');overlay.id=PANEL;overlay.dataset.open='0';
 overlay.setAttribute('aria-label','HH One Service Center');
 var sheet=elt('div','hhSheet',overlay);sheet.setAttribute('role','dialog');sheet.setAttribute('aria-modal','true');
 var top=elt('div','hhTop',sheet);txt('h2','HH One · Service Center',top);
 var close=elt('button','',top);close.id='hhOneClose500';close.type='button';close.textContent='✕';close.setAttribute('aria-label','Bezárás');
 var body=elt('div');body.id='hhOneBody500';sheet.appendChild(body);document.body.appendChild(overlay);
 b.addEventListener('click',openPanel);close.addEventListener('click',closePanel);
 overlay.addEventListener('click',function(e){if(e.target===overlay)closePanel()});
 document.addEventListener('keydown',function(e){if(e.key==='Escape'&&overlay.dataset.open==='1')closePanel()});
 updateBadge();refresh(true);
 var params=new URL(root.location.href).searchParams;
 if(params.get('hhone')==='service')root.setTimeout(openPanel,400);
 timer=root.setInterval(function(){if(document.visibilityState==='visible'&&$id(PANEL)?.dataset.open!=='1')refresh(false)},refreshEvery);
 document.addEventListener('visibilitychange',function(){if(document.visibilityState==='visible')refresh(true)});
 root.addEventListener('healthhub:device-registry-updated',function(){refresh(true)});
  root.addEventListener('healthhub:central-auth-changed',function(){if(document.visibilityState==='visible')refresh(true)});
}
root.HH_ONE_RAG_V500=Object.freeze({classify:classify,classifyCentral:classifyCentral,refresh:refresh,open:openPanel});
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',mount,{once:true});
else mount();
// document.open()/write() can replace the original document while external
// scripts are in flight. This explicit fallback fires even if DOMContentLoaded
// occurred in an earlier document generation; mount remains idempotent.
root.setTimeout(mount,80);
root.addEventListener('pageshow',mount);
})(window);
