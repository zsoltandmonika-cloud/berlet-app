const UUID=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
export function projectBudySettings(value){
 if(!value||Object.keys(value).sort().join(',')!=='accountIds,enabled,sound'||typeof value.enabled!=='boolean'||typeof value.sound!=='boolean'||!Array.isArray(value.accountIds)||value.accountIds.length>100||value.accountIds.some(x=>typeof x!=='string'||!UUID.test(x)))throw Error('invalid_notification_binding');
 const accountIds=value.accountIds.map(x=>x.toLowerCase());if(new Set(accountIds).size!==accountIds.length)throw Error('invalid_notification_binding');
 return {enabled:value.enabled,sound:value.sound,accountIds:accountIds.sort()};
}
export function activeBudyAccounts(rows,profile){
 if(!['m','z'].includes(profile)||!Array.isArray(rows))return [];
 const seen=new Set();return rows.filter(c=>{
  const id=c?.connectionId;if(c?.profile!==profile||c.status!=='active'||!['gmail','outlook','m365'].includes(c.provider)||typeof id!=='string'||!UUID.test(id)||seen.has(id.toLowerCase()))return false;
  seen.add(id.toLowerCase());return true;
 });
}
export function selectionForBudy(value,rows,profile){
 const v=projectBudySettings(value),allowed=new Set(activeBudyAccounts(rows,profile).map(c=>c.connectionId.toLowerCase()));
 return {...v,accountIds:v.accountIds.filter(id=>allowed.has(id))};
}
export function createBudySettingsPanel({doc=document,profile,rows,accountName,initial,save,back,isActive,en=false,nativePair=null,testOnly=false,autoConnect=null}){
 const tr=(hu,english)=>en?english:hu;
 const make=(tag,text='',cls='')=>{const el=doc.createElement(tag);el.textContent=text;if(cls)el.className=cls;return el};
 const root=make('form','','co-panel co-compose co-budy-settings'),accounts=activeBudyAccounts(rows,profile),prefs=selectionForBudy(initial,rows,profile);
 const selected=new Set(prefs.accountIds),boxes=new Map();
 const control=(text,action)=>{const b=make('button',text,'co-tool');b.type='button';b.onclick=action;return b};
 const check=(title,checked)=>{const label=make('label',title,'co-compose-label'),input=make('input');input.type='checkbox';input.checked=checked;label.prepend(input);return {label,input}};
 const master=check('Budy Mail Indicator',prefs.enabled),sound=check(tr('Loud Edition hangjelzés','Loud Edition sound'),prefs.sound);
 const group=make('fieldset','','co-panel'),status=make('p','','co-caption');status.setAttribute('role','status');
 const counter=make('p','','co-caption');counter.setAttribute('aria-live','polite');
 const sync=()=>{for(const [id,box] of boxes)box.checked=selected.has(id);counter.textContent=selected.size+' / '+accounts.length+' '+tr('fiók kiválasztva','accounts selected')};
 const all=control(tr('Összes kijelölése','Select all'),()=>{for(const c of accounts)selected.add(c.connectionId.toLowerCase());sync()});
 const none=control(tr('Egyik sem','Select none'),()=>{selected.clear();sync()});
 group.append(make('legend',tr('Figyelt fiókok','Monitored accounts')),all,none,counter);
 for(const c of accounts){const id=c.connectionId.toLowerCase(),item=check(accountName(c),selected.has(id));boxes.set(id,item.input);
  item.input.onchange=()=>{if(item.input.checked)selected.add(id);else selected.delete(id);sync()};group.append(item.label);}
 if(!accounts.length)group.append(make('p',tr('Nincs aktív fiók.','No active accounts.'),'co-caption'));
 sync();
 const submit=make('button',tr('Mentés','Save'),'co-tool');submit.type='submit';const cancel=control(tr('Vissza','Back'),back);
 root.append(make('h2','Budy Mail Indicator'),master.label,group,sound.label,make('p',tr('Csak a kiválasztott fiókok jelzik Budyt. Az új fiókok alapból nincsenek kijelölve. A normál levélértesítések külön beállításai megmaradnak; Budyhoz aktív SHO push szükséges.','Only selected accounts trigger Budy. New accounts are not selected automatically. Regular mail notification settings are unchanged; Budy needs an active SHO push connection.'),'co-caption'),submit,cancel,status);
 if(testOnly){
  for(const el of [master.label,group,sound.label,submit])el.hidden=true;
  root.append(make('p',tr('Android tesztmód: a meglévő levélértesítések változatlanok. Először párosítás, majd tesztértesítés.','Android test mode: existing mail alerts remain unchanged. Pair first, then request a test.'),'co-caption'));
 }
 if(typeof nativePair==='function'){
  const automatic=typeof autoConnect==='function';
  const pair=make('fieldset','','co-panel'),pairStatus=make('p','','co-caption');pairStatus.setAttribute('role','status');
  const code=make('input');code.type='text';code.readOnly=true;code.autocomplete='off';code.hidden=true;code.setAttribute('aria-label',tr('Egyszer használatos párosítási kód','One-time pairing code'));
  let pairBusy=false,codeTimer=null;
  const clearCode=()=>{code.value='';code.hidden=true;if(codeTimer!==null)clearTimeout(codeTimer);codeTimer=null};
  const action=async kind=>{
   if(pairBusy||!isActive()||(testOnly&&kind==='activate'))return;
   if(kind==='activate'&&!doc.defaultView.confirm(tr('Megérkezett a Budy tesztértesítés a telefonodra, és ellenőrizted a hangot?','Did the Budy test notification arrive on your phone, and did you check its sound?')))return;
   if(kind==='revoke'&&!doc.defaultView.confirm(tr('Kikapcsolod ezen a készüléken a natív Budy értesítést?','Disable native Budy notifications on this device?')))return;
   clearCode();pairBusy=true;
   for(const b of pairButtons)b.disabled=true;
   try{
    if(kind==='auto')pairStatus.textContent=tr('AutoConnect · párosítás folyamatban…','AutoConnect · connecting…');
    const r=kind==='auto'?await autoConnect():await nativePair(kind);if(!isActive())return;
    if(kind==='auto'){if(r?.prepared!==true)throw Error('invalid_live_response');pairStatus.textContent=tr('Az eredmény a megnyíló HH One ablakban jelenik meg.','The result appears in the HH One app.')}
    else if(kind==='issue'){code.value=r.code;code.hidden=false;codeTimer=setTimeout(clearCode,r.expiresIn*1000);pairStatus.textContent=tr('Másold a kódot a telefon natív Budy párosító képernyőjére. 10 percig használható.','Enter this code on the phone’s native Budy pairing screen. Valid for 10 minutes.')}
    else if(kind==='test')pairStatus.textContent=r.testSent?tr('Teszt elküldve. A telefonos megérkezést még ellenőrizni kell.','Test submitted. Confirm delivery on the phone.'):tr('A tesztet nem sikerült elküldeni.','Test could not be sent.');
    else pairStatus.textContent=kind==='activate'?tr('Natív Budy engedélyezve.','Native Budy enabled.'):tr('Natív Budy kikapcsolva.','Native Budy disabled.');
   }catch{if(isActive())pairStatus.textContent=kind==='auto'?tr('AutoConnect nem indítható. Ellenőrizd a SHO háttérértesítést és a HH One bejelentkezést.','AutoConnect could not start. Check SHO background notifications and HH One sign-in.'):tr('A natív párosítás nem érhető el vagy a teszt még nincs igazolva.','Native pairing is unavailable or the test is not verified.')}
   finally{pairBusy=false;for(const b of pairButtons)b.disabled=false}
  };
  const pairButtons=[automatic?control('AutoConnect',()=>action('auto')):control(tr('Párosítási kód','Pairing code'),()=>action('issue')),control(tr('Tesztértesítés','Test notification'),()=>action('test')),control(tr('Aktiválás a teszt után','Activate after test'),()=>action('activate')),control(tr('Natív kapcsolat törlése','Remove native connection'),()=>action('revoke'))];
  if(testOnly)pairButtons[2].hidden=true;
  pair.append(make('legend',tr('Android · Budy párosítás','Android · Budy pairing')),make('p',tr('Csak a telefonon ellenőrzött teszt után aktiválható. A szokásos levélértesítések megmaradnak a párosítás során.','Activation requires a verified phone test. Regular mail alerts remain active during pairing.'),'co-caption'),...pairButtons,...(automatic?[]:[code]),pairStatus);
  root.insertBefore(pair,submit);
 }
 let busy=false;
 root.onsubmit=async e=>{e.preventDefault();if(testOnly||busy||!isActive())return;busy=true;
  const inputs=[master.input,sound.input,...boxes.values(),all,none,submit,cancel];for(const x of inputs)x.disabled=true;
  try{const result=await save(projectBudySettings({enabled:master.input.checked,sound:sound.input.checked,accountIds:[...selected]}));if(!isActive())return;
   const v=selectionForBudy(result,rows,profile);selected.clear();v.accountIds.forEach(id=>selected.add(id));master.input.checked=v.enabled;sound.input.checked=v.sound;sync();status.textContent=tr('Budy beállításai mentve.','Budy settings saved.');
  }catch{if(isActive())status.textContent=tr('A mentés nem sikerült. Ellenőrizd a kapcsolatot és próbáld újra.','Save failed. Check the connection and retry.')}
  finally{busy=false;for(const x of inputs)x.disabled=false}
 };
 return root;
}
