/* Central Connect pilot. Evidence is volatile. Never issue GPS commands from the launcher. */
(function(w,d){
 'use strict';
 const owners=['zsolt','monika'];
 function summarize(f={},b={},calendar='unknown',ota='unknown',now=Date.now()){
  const out={google:f.google||'unknown',calendar,dropbox:b.dropbox||'unknown',vault:b.vault||'unknown',
   registry:b.registry==='mismatch'?'mismatch':'unknown',ota:ota==='ok'?'ok':ota==='update'?'update':'unknown'};
  const age=t=>now-Date.parse(t||'');
  const fresh=(t,min)=>age(t)>=0&&age(t)<min*60000;
  for(const p of owners)for(const k of ['gps','health','remote'])out[k+p]='unknown';
  if(out.registry==='mismatch'||!b.ids||!Array.isArray(f.devices)||out.google!=='ok'||out.dropbox!=='ok')return out;
  const matching=owners.map(p=>f.devices.filter(x=>x.profile_key===p&&x.verified_at&&x.device_id===b.ids[p]));
  if(matching.some(a=>a.length!==1)||!b.ids.zsolt||!b.ids.monika||b.ids.zsolt===b.ids.monika){
   out.registry='mismatch';return out
  }
  out.registry='ok';
  owners.forEach((p,i)=>{
   const a=b.reports?.[p],row=matching[i][0];
   if(!a||row.state!=='online'||!fresh(row.last_seen_at,20)||!fresh(a.lastSeenAt,20))return;
   out['gps'+p]=a.familyGuardNativeGpsActive===false?'stopped':
    a.familyGuardNativeGpsActive===true&&a.familyGuardUploadStatus==='uploaded'&&
    fresh(a.smartLocationLastFixAt,2)&&fresh(a.familyGuardLastUploadedAt,2)?'ok':'stale';
   out['health'+p]=!a.lastHealthError&&fresh(a.lastHealthSyncAt,90)?'ok':'stale';
   out['remote'+p]=a.remoteAdminAllowed===true&&
    ['gps_repair','remote_config','agent_reconcile'].every(key=>Array.isArray(a.capabilities)&&a.capabilities.includes(key))?'ok':'approval';
  });
  return out;
 }
 function color(rows){
  const values=Object.values(rows);
  if(values.length&&values.every(x=>x==='ok'))return 'green';
  if(values.some(x=>['mismatch','missing','approval','stopped','stale','login','update'].includes(x)))return 'red';
  return 'unknown';
 }
 if(typeof module!=='undefined'&&module.exports){module.exports={summarize,color};return}
 // The pilot URL selects presentation only. All data access still requires the user's own grants.
 const q=new URLSearchParams(w.location.search);
 if(q.get('ccpilot')!=='1'||(q.get('sh9native')==='1'&&q.get('hhOwner')!=='zsolt'))return;
 const lamp=d.getElementById('sh9OtaIndicatorV1043');
 if(!lamp||lamp.dataset.central||!w.HTMLDialogElement)return;
 const css=d.createElement('style');
 css.textContent=`
 #sh9OtaIndicatorV1043[data-central] .sh9-ota-led-v1043{background:var(--cc)!important;box-shadow:0 0 8px var(--cc)!important;animation:none!important}
 #sh9OtaIndicatorV1043[data-central]::before{border-color:var(--cc)!important}
 #shoCC{width:min(92vw,440px);max-height:82dvh;background:linear-gradient(145deg,#39232c,#15151d 74%);color:#fff3ec;border:1px solid #be9283;border-radius:22px;padding:18px;box-sizing:border-box;font:14px/1.45 system-ui;overflow:auto}
 #shoCC::backdrop{background:#080712b0;backdrop-filter:blur(5px)}
 #shoCC h2{margin:0 0 8px;font-size:21px}
 #shoCC p{color:#ebcfc3;margin:10px 0}
 #shoCC .ccrow{display:flex;justify-content:space-between;gap:14px;border-bottom:1px solid #ffffff20;padding:8px 0}
 #shoCC .ccrow b{text-align:right;font-size:13px;font-weight:550}
 #shoCC button,#shoCC a{display:inline-flex;align-items:center;min-height:44px;background:#ffffff0b;border:1px solid #ceaa9a73;border-radius:15px;color:inherit;text-decoration:none;padding:6px 12px;margin:6px 5px 0 0;font:inherit;box-sizing:border-box;cursor:pointer}
 #shoCC .close{float:right;margin:0;min-width:44px;justify-content:center}
 `;
 d.head.append(css);
 const panel=d.createElement('dialog');panel.id='shoCC';panel.setAttribute('aria-label','Central Connect');
 panel.innerHTML='<button class="close" type="button" aria-label="Bezárás">×</button><h2>Central Connect</h2><p role="status"></p><div class="rows"></div><p class="hint"></p><button class="retry" type="button">Újraellenőrzés</button><button type="button" class="ota">OTA frissítő</button><nav></nav>';
 d.body.append(panel);
 const get=s=>panel.querySelector(s);
 const names={google:'Google · Family Guard',calendar:'Microsoft · Agenda API',dropbox:'Dropbox',vault:'Vault · két profilfájl',registry:'Telefonok párosítása',ota:'OTA',gpszsolt:'GPS · Zsolt',gpsmonika:'GPS · Mónika',healthzsolt:'Szinkron · Zsolt',healthmonika:'Szinkron · Mónika',remotezsolt:'Távoli jogosultság · Zsolt',remotemonika:'Távoli jogosultság · Mónika'};
 const labels={ok:'Rendben',unknown:'Nincs igazolás',update:'Frissítés elérhető',approval:'Engedély kell',login:'Belépés kell',mismatch:'Eltérő azonosító',stopped:'Leállt',stale:'Nincs friss adat',missing:'Hiányzik',external:'Külső böngésző'};
 const titles={green:'Az ellenőrzött kapcsolatok rendben',unknown:'Hiányzó visszaigazolás',checking:'Ellenőrzés és kapcsolatmegújítás…',red:'Beavatkozás szükséges'};
 const indicators={green:'#53e7a4',red:'#ff696d',checking:'#ffc568',unknown:'#b7bcc7'};
 let current='unknown',evidence,active,generation=0,expiry,retry,hold,bypass=false,held=false,attempt=0;
 function title(){
  const t='Central Connect · '+titles[current];
  if(lamp.getAttribute('aria-label')!==t)lamp.setAttribute('aria-label',t);
  if(lamp.title!==t)lamp.title=t;
 }
 function paint(state,rows={}){
  current=state;lamp.dataset.central=state;lamp.style.setProperty('--cc',indicators[state]);title();
  get('[role=status]').textContent=titles[state];get('.retry').disabled=state==='checking';
  const list=get('.rows');list.replaceChildren();
  for(const [k,v] of Object.entries(rows)){
   const row=d.createElement('div'),b=d.createElement('b');row.className='ccrow';
   row.textContent=names[k];b.textContent=labels[v]||labels.unknown;b.style.color=v==='ok'?indicators.green:'#f7c4ae';
   row.append(b);list.append(row);
  }
  const nav=get('nav');nav.replaceChildren();
  function link(label,url){const a=d.createElement('a');a.textContent=label;a.href=url;nav.append(a)}
  if(rows.google&&rows.google!=='ok')link('Google-belépés','../healthhub/guardian/');
  if(rows.calendar&&rows.calendar!=='ok'){
   link('Microsoft · kapcsolat megújítása',rows.calendar==='external'?'./?sh9external=calendar&sh9calendar=1':'./central-connect-pilot.html?sh9calendar=1&ccpilot=1');
   link('Outlook naptár','https://outlook.live.com/calendar/0/view/month');
  }
  for(const p of owners)if(rows['gps'+p]&&rows['gps'+p]!=='ok')
   link((p==='zsolt'?'Zsolt':'Mónika')+' · GPS ellenőrzése','../healthhub/central-connect-pilot.html?hhone=service&ccgps='+p);
  if(['vault','dropbox','registry'].some(k=>rows[k]&&rows[k]!=='ok'))link('Fiókok és párosítás','../healthhub/index.html?sh9nav=admin');
  if(Object.keys(rows).some(k=>/^(gps|health|remote)/.test(k)&&rows[k]!=='ok'))link('HH One · telefonok','../healthhub/index.html?hhone=service');
  get('.hint').textContent=rows.calendar==='external'?'A külső Outlook belépése itt nem ellenőrizhető.':'A zöld jelzés a felsorolt ellenőrzésekre vonatkozik. A távoli jogosultság nem igazolja a parancs végrehajtását.';
 }
 function display(){
  if(!evidence)return;
  const rows=summarize(...evidence,lamp.dataset.state);
  paint(color(rows),rows);
 }
 function reset(){
  generation++;clearTimeout(expiry);clearTimeout(retry);active?.abort();active=null;evidence=null;paint('unknown')
 }
 async function run(manual=false){
  if(active||d.hidden)return;
  reset();
  if(!w.navigator.onLine)return;
  if(manual)attempt=0;
  const id=generation,c=new AbortController();active=c;paint('checking');
  const timer=setTimeout(()=>c.abort(),12000);
  function safe(task){
   return Promise.race([Promise.resolve().then(task).catch(()=>undefined),
    new Promise(resolve=>c.signal.addEventListener('abort',()=>resolve(undefined),{once:true}))]);
  }
  const values=await Promise.all([safe(()=>w.HH_FAMILY_NOTIFIER_V880?.familyEvidence()),
    safe(()=>w.shoDropboxCheck(c.signal)),safe(()=>w.shoAgendaCheck(c.signal))]);
  clearTimeout(timer);
  if(id!==generation)return;
  active=null;evidence=values;display();
  // Re-evaluate the last evidence as its timestamps expire. No background requests.
  const limit=Date.now()+5*60000;
  function tick(){
   if(id!==generation)return;
   if(Date.now()>=limit){restart();return}
   display();expiry=setTimeout(tick,10000);
  }
  expiry=setTimeout(tick,10000);
  if((!values[0]||!values[1]||!values[2]||values[1].dropbox==='unknown'||values[0].google==='unknown'||values[2]==='unknown')&&attempt++===0)retry=setTimeout(()=>run(),20000);
 }
 function open(){if(!panel.open)panel.showModal()}
 get('.close').onclick=()=>panel.close();get('.retry').onclick=()=>run(true);
 get('.ota').onclick=()=>{panel.close();bypass=true;try{lamp.click()}finally{bypass=false}};
 lamp.addEventListener('pointerdown',()=>{held=false;clearTimeout(hold);hold=setTimeout(()=>{held=true;open()},600)});
 for(const t of ['pointerup','pointercancel','pointerleave'])lamp.addEventListener(t,()=>clearTimeout(hold));
 lamp.addEventListener('contextmenu',e=>{e.preventDefault();open()});
 lamp.addEventListener('click',e=>{
  if(bypass)return;
  e.preventDefault();e.stopImmediatePropagation();open();
  if(!held)void run(true);held=false;
 },true);
 new MutationObserver(changes=>{if(changes.some(x=>x.attributeName==='data-state'))display();title()})
   .observe(lamp,{attributes:true,attributeFilter:['data-state','title','aria-label']});
 function restart(){reset();attempt=0;retry=setTimeout(()=>run(),350)}
 // An explicit pilot visit makes the test panel discoverable.
 if(q.get('panel')==='1'&&!q.has('sh9calendar'))open();
 w.addEventListener('storage',e=>{if(!e.key||['hh-profile','hh-guardian-family-auth-v785','hh-dropbox-token-v2','hh-supabase-health-session-v1'].includes(e.key))restart()});
 for(const name of ['online','pageshow','hh-family-profile-changed'])w.addEventListener(name,restart);
 for(const name of ['offline','pagehide'])w.addEventListener(name,reset);
 d.addEventListener('visibilitychange',()=>d.hidden?reset():restart());
 restart();
})(typeof window==='undefined'?null:window,typeof document==='undefined'?null:document);
