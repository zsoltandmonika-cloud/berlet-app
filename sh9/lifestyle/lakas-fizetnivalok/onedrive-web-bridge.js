/* SHO Lakásfizetnivalók · isolated OneDrive web pilot
 * Existing native app client ID, existing OneDrive Appok/Lakás Fizetnivalók folder, OAuth 2.0 PKCE.
 * A Microsoft Entra SPA redirect registration is required for the hosting URL.
 * Does not write until an existing, valid OneDrive JSON was downloaded.
 * Credentials survive reload within the same tab via sessionStorage, never localStorage.
 * Automatic sync: newer saved local edits win; remote wins on a clean device. Backups and verified readback remain.
 */
((w)=>{
'use strict';
const APP_ID='506955c0-a62c-4391-8807-1e7ab2e237fd';
const AUTH='https://login.microsoftonline.com/common/oauth2/v2.0';
const API='https://graph.microsoft.com/v1.0';
// Standard OneDrive folder outside /special/approot needs delegated Files.ReadWrite.
// Never infer that AppFolder grants access to arbitrary personal OneDrive folders.
// User.Read supports an authoritative /me identity check BEFORE any OneDrive access.
const SCOPE='Files.ReadWrite User.Read openid profile offline_access';
const EXPECTED_ACCOUNT='zsolt.monika@outlook.com';
const ROOT_FOLDER='/me/drive/root:/Appok/Lak%C3%A1s%20Fizetnival%C3%B3k';
const DATA_FILE=ROOT_FOLDER+'/lakas_fizetnivalok.json';
const PHOTO_FOLDER=ROOT_FOLDER+'/meter_photos';
const STATE_KEY='sho_lakas_pkce_single_v1';
const LOCAL_DATA='lakas_fizetnivalok_v1_1';
const SESSION_KEY='sho_lakas_session_v2', SYNC_KEY='sho_lakas_verified_snapshot_v2';
let refreshPromise=null, generation=0;
function sessionSave(){try{sessionStorage.setItem(SESSION_KEY,JSON.stringify(credentials))}catch(_){}}
// Keep only live application data in localStorage. Backup/snapshot data belongs
// in IndexedDB, which also accommodates legacy meter-photo-containing backups.
let snapshotCache=null, dbPromise=null, storageReady=null;
function openSyncDb(){
 if(!dbPromise)dbPromise=new Promise((resolve,reject)=>{
  const req=w.indexedDB.open('sho_lakas_sync_storage_v1',1);
  req.onupgradeneeded=()=>{if(!req.result.objectStoreNames.contains('records'))req.result.createObjectStore('records')};
  req.onsuccess=()=>resolve(req.result);
  req.onerror=()=>reject(req.error||Error('Helyi mentési tár nem elérhető'));
 }).catch(e=>{dbPromise=null;throw e});
 return dbPromise;
}
async function dbGet(key){
 const db=await openSyncDb();
 return new Promise((resolve,reject)=>{
  const req=db.transaction('records','readonly').objectStore('records').get(key);
  req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);
 });
}
async function dbPutMany(entries){
 if(!entries.length)return;
 const db=await openSyncDb();
 return new Promise((resolve,reject)=>{
  const tx=db.transaction('records','readwrite');
  tx.oncomplete=()=>resolve();tx.onabort=()=>reject(tx.error||Error('Helyi biztonsági mentés megszakadt'));
  tx.onerror=()=>reject(tx.error||Error('Helyi biztonsági mentés sikertelen'));
  for(const [key,val] of entries)tx.objectStore('records').put(val,key);
 });
}
function isLegacyBackup(key){return typeof key==='string'&&(key.startsWith('lakas_web_before_cloud_')||key.startsWith('lakas_web_remote_backup_'))}
async function migrateStorage(){
 const legacy=[];
 for(let i=0;i<localStorage.length;i++){const key=localStorage.key(i);if(isLegacyBackup(key))legacy.push([key,localStorage.getItem(key)])}
 const old=localStorage.getItem(SYNC_KEY);
 const stored=await dbGet(SYNC_KEY);
 let parsed=null;try{parsed=JSON.parse(old||'null')}catch(_){}
 const entries=legacy.filter(([,v])=>v!==null);
 if(!stored&&parsed)entries.push([SYNC_KEY,parsed]);
 await dbPutMany(entries);
 // Delete only the exact old copies after IndexedDB's transaction has committed.
 // Never remove active finance data or any other SHO module's storage.
 for(const [key,val] of legacy)if(localStorage.getItem(key)===val)localStorage.removeItem(key);
 if(old!==null&&(stored||parsed)&&localStorage.getItem(SYNC_KEY)===old)localStorage.removeItem(SYNC_KEY);
 snapshotCache=stored||parsed;
}
function prepareStorage(){if(!storageReady)storageReady=migrateStorage().catch(e=>{storageReady=null;throw e});return storageReady}
function snapshot(){return snapshotCache}
async function remember(){
 const next={id:baseline.id,etag:baseline.etag,local:localStorage.getItem(LOCAL_DATA)};
 await dbPutMany([[SYNC_KEY,next]]);snapshotCache=next;
}
function clean(){const s=snapshot();try{return !!s&&same(payloadView(JSON.parse(s.local)),payloadView(JSON.parse(localStorage.getItem(LOCAL_DATA))))}catch(_){return false}}
async function backup(remote){
 const local=localStorage.getItem(LOCAL_DATA), entries=[];
 if(local)entries.push(['latest_local_backup',local]);
 if(remote)entries.push(['latest_remote_backup',JSON.stringify(remote)]);
 await dbPutMany(entries);
}
let credentials=null,baseline=null,writeEnabled=false,accountVerified=false,serial=Promise.resolve(),pending=null,timer=null;
const report=message=>{if(typeof w.onOneDriveStatus==='function')w.onOneDriveStatus(message); else console.info(message)};
const description=e=>e?.message || String(e);
const uri=()=>w.location.origin+w.location.pathname;
function showAccount(email){
 const badge=w.document?.getElementById('oneDriveAccountBadge');
 if(!badge)return;
 badge.textContent=email?'🔐 Ellenőrzött OneDrive-fiók: '+email:'🔒 OneDrive-fiók: nincs ellenőrzött bejelentkezés';
 badge.style.color=email?'#b6f8d1':'#d4b681';
}
function b64(bytes){let s='';for(let b of bytes)s+=String.fromCharCode(b);return btoa(s).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');}
function rand(n){const a=new Uint8Array(n);crypto.getRandomValues(a);return b64(a);}
async function pkceHash(verifier){return b64(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(verifier))));}
async function exchange(data){
 const res=await fetch(AUTH+'/token',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams(data)});
 const json=await res.json();if(!res.ok||!json.access_token)throw Error((json.error_description||json.error||'Microsoft belépési hiba')+'; ellenőrizd a regisztrált SPA redirect URI-t.');
 credentials={access:json.access_token,refresh:json.refresh_token||credentials?.refresh,until:Date.now()+1000*Math.max(60,Number(json.expires_in||3600))};
 sessionSave();
}
async function signIn(){
 if(!(w.isSecureContext&&(w.location.protocol==='https:'||(w.location.protocol==='http:'&&['localhost','127.0.0.1'].includes(w.location.hostname)))))throw Error('A Microsoft webes belépéshez HTTPS-es SHO URL szükséges.');
 const state=rand(24),verifier=rand(48),challenge=await pkceHash(verifier);
 sessionStorage.setItem(STATE_KEY,JSON.stringify({state,verifier,at:Date.now(),redirect:uri()}));
 const url=new URL(AUTH+'/authorize');
 Object.entries({client_id:APP_ID,response_type:'code',redirect_uri:uri(),response_mode:'query',scope:SCOPE,code_challenge:challenge,code_challenge_method:'S256',state,prompt:'select_account',login_hint:EXPECTED_ACCOUNT}).forEach(([k,v])=>url.searchParams.set(k,v));
 w.location.assign(url.toString());
}
async function consumeRedirect(){
 const u=new URL(w.location.href),code=u.searchParams.get('code'),error=u.searchParams.get('error');if(!code&&!error){try{credentials=JSON.parse(sessionStorage.getItem(SESSION_KEY)||'null')}catch(_){} if(credentials){try{await verifyAccount()}catch(e){signOut(false);report('🟠 OneDrive munkamenet nem állítható helyre: '+description(e));return;}try{await syncRead()}catch(e){report('🟠 OneDrive adatellenőrzés: '+description(e))}}return;}
 const state=u.searchParams.get('state');for(const k of ['code','state','session_state','error','error_description'])u.searchParams.delete(k);
 w.history.replaceState(null,'',u.pathname+u.search+u.hash);
 const data=sessionStorage.getItem(STATE_KEY);sessionStorage.removeItem(STATE_KEY);
 if(error){report('Microsoft belépés megszakítva: '+error);return;}
 if(!data)throw Error('Hiányzik a bejelentkezés biztonsági állapota.');
 const saved=JSON.parse(data);if(!state||state!==saved.state||saved.redirect!==uri()||Date.now()-saved.at>600000)throw Error('Érvénytelen OAuth állapot.');
 await exchange({client_id:APP_ID,grant_type:'authorization_code',code,code_verifier:saved.verifier,redirect_uri:uri(),scope:SCOPE});
 try{await verifyAccount();}
 catch(e){signOut(false);throw e;}
 report('🟢 Ellenőrzött Microsoft-fiók: '+EXPECTED_ACCOUNT);await syncRead();
}
async function token(){
 if(credentials && Date.now()+60000<credentials.until)return credentials.access;
 if(!credentials?.refresh)throw Error('OneDrive bejelentkezés szükséges.');
 if(!refreshPromise)refreshPromise=exchange({client_id:APP_ID,grant_type:'refresh_token',refresh_token:credentials.refresh,scope:SCOPE}).finally(()=>{refreshPromise=null});
 await refreshPromise;
 return credentials.access;
}
async function graph(path,opts={}){
 if(!accountVerified && !path.startsWith('/me?'))requireAccount();
 const res=await fetch(API+path,{...opts,cache:'no-store',headers:{Authorization:'Bearer '+await token(),...(opts.headers||{})}});
 if(!res.ok)throw Error('Microsoft Graph HTTP '+res.status+(res.status===412?' (másik eszköz módosította a fájlt)':''));
 return res.json();
}
async function verifyAccount(){
 // The login_hint merely pre-fills the picker; this Graph check enforces the real identity.
 // Never infer account identity from cached browser sessions or the selected login label.
 const user=await graph('/me?$select=id,mail,userPrincipalName');
 const emails=[user.mail,user.userPrincipalName].filter(v=>typeof v==='string').map(v=>v.trim().toLowerCase());
 if(!emails.includes(EXPECTED_ACCOUNT)){
  const actual=emails.join(' / ')||'nem azonosítható';
  throw Error('Nem a Lakásfizetnivalókhoz tartozó Microsoft-fiók jelentkezett be ('+actual+'). Válaszd ezt: '+EXPECTED_ACCOUNT+'. OneDrive-művelet letiltva.');
 }
 accountVerified=true;
 showAccount(EXPECTED_ACCOUNT);
}
function requireAccount(){if(!accountVerified)throw Error('OneDrive hozzáférés tiltva: előbb igazold a '+EXPECTED_ACCOUNT+' fiókot.');}
async function meta(){
 requireAccount();
 // Keep full driveItem metadata; select filters sometimes omit transient downloadUrl.
 return graph(DATA_FILE);
}
function valid(x){
 if(!x||!Array.isArray(x.months)||!Array.isArray(x.expenses)||x.months.length>120||x.expenses.length>20000||x.months.some(y=>typeof y.key!=='string'))throw Error('A OneDrive adatfájl szerkezete nem megfelelő, nem módosítunk adatot.');return x;
}
async function bodyOf(fileMeta){
 // The downloadUrl is a transient Microsoft Graph instance annotation.
 // The first metadata call may omit it even though the file exists.
 let link=fileMeta?.['@microsoft.graph.downloadUrl'];
 if(!link && fileMeta?.id){
  const id=encodeURIComponent(fileMeta.id);
  const again=await graph('/me/drive/items/'+id+'?$select=id,%40microsoft.graph.downloadUrl');
  link=again['@microsoft.graph.downloadUrl'];
  if(!link){
   const full=await graph('/me/drive/items/'+id);
   link=full['@microsoft.graph.downloadUrl'];
  }
 }
 if(!link || !/^https:\/\//i.test(link))throw Error('A Microsoft Graph nem adott letöltési URL-t. Az eredeti OneDrive-adatokhoz nem nyúltunk.');
 // A preauthenticated download URL needs NO Authorization header.
 // Never use /content in a browser: its 302 redirect fails with CORS preflight.
 const res=await fetch(link,{credentials:'omit',cache:'no-store'});
 if(!res.ok)throw Error('OneDrive letöltés: HTTP '+res.status);
 return res;
}

function stable(x){
 if(Array.isArray(x))return '['+x.map(stable).join(',')+']';
 if(x&&typeof x==='object')return '{'+Object.keys(x).sort().map(k=>JSON.stringify(k)+':'+stable(x[k])).join(',')+'}';
 return JSON.stringify(x);
}
function payloadView(x){
 if(!x)return null;
 const y=JSON.parse(JSON.stringify(x));delete y.updatedAt;delete y.version;
 for(const m of y.months||[])delete m.meterPhotoDataUrl;
 return y;
}
function same(a,b){return stable(a)===stable(b)}
function substantive(x){return x!==null&&x!==undefined&&x!==''}
function safeKey(k){return !['__proto__','constructor','prototype'].includes(k)}
// With no common ancestor, absence never means deletion. Remote remains the base.
function reconciliation(local,remote){
 const result=JSON.parse(JSON.stringify(remote)),choices=[];
 const add=(label,l,r,apply,selected=false)=>choices.push({label,local:l,remote:r,apply,selected});
 const meterKeys=['meter','usage','mvmBill','electricity','meterPhotoFile','meterPhotoAt'];
 const monthlyKeys=['rent','common','heat','water','parking','paid','paidDate','balance'];
 for(const m of local.months){
  if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(m.key))continue;
  const old=result.months.find(x=>x.key===m.key);
  const target=()=>{let x=result.months.find(y=>y.key===m.key);if(!x){x={key:m.key,label:m.label||m.key};result.months.push(x)}return x};
  const r=old||{};
  if(substantive(m.meter)){
   const values=Object.fromEntries(meterKeys.filter(k=>substantive(m[k])&&(k!=='meterPhotoFile'&&k!=='meterPhotoAt'||!!m.meterPhotoDataUrl)).map(k=>[k,m[k]]));
   const previous=Object.fromEntries(Object.keys(values).map(k=>[k,r[k]??null]));
   if(!same(values,previous))add(m.key+' · Villanyóra és áramdíj',values,previous,()=>Object.assign(target(),values),!substantive(r.meter));
  }else if(substantive(m.electricity)&&!same(m.electricity,r.electricity))add(m.key+' · Áramdíj',m.electricity,r.electricity??null,()=>{target().electricity=m.electricity},!substantive(r.electricity));
  for(const k of monthlyKeys)if(substantive(m[k])&&!same(m[k],r[k]))add(m.key+' · '+({rent:'Bérleti díj',common:'Közös költség',heat:'Hődíj',water:'Vízdíj',parking:'Parkoló',paid:'Befizetés',paidDate:'Befizetés dátuma',balance:'Egyenleg'}[k]),m[k],r[k]??null,()=>{target()[k]=m[k]},!substantive(r[k]));
 }
 for(const e of local.expenses){
  if(!e||!substantive(e.id))continue;
  const i=result.expenses.findIndex(x=>String(x.id)===String(e.id)),r=i<0?null:result.expenses[i];
  if(!same(e,r))add('Kiadás · '+(e.date||'')+' '+(e.name||e.category||''),e,r,()=>{const j=result.expenses.findIndex(x=>String(x.id)===String(e.id));if(j<0)result.expenses.push(e);else result.expenses[j]=e},false);
 }
 for(const k of ['expenseCategories','expenseCategoryBudgets']){
  if(local[k]&&typeof local[k]==='object'&&!same(local[k],remote[k])){
   for(const name of Object.keys(local[k]).filter(safeKey)){
    const v=local[k][name],r=remote[k]?.[name];
    if(!same(v,r))add((k==='expenseCategories'?'Kategória · ':'Keret · ')+name,v,r??null,()=>{result[k]={...(result[k]||{}),[name]:v}},false);
   }
  }
 }
 return {result,choices};
}
function changedFields(base,local,remote){
 const result=JSON.parse(JSON.stringify(remote));
 const own=(o,k)=>Object.prototype.hasOwnProperty.call(o||{},k);
 const copy=(v)=>v===undefined?undefined:JSON.parse(JSON.stringify(v));
 function fields(b,l,r){
  const out={...r};
  for(const k of new Set([...Object.keys(b||{}),...Object.keys(l||{})])){
   if(!safeKey(k)||k==='meterPhotoDataUrl'||same(b?.[k],l?.[k]))continue;
   if(own(l,k))out[k]=copy(l[k]);else delete out[k];
  }return out;
 }
 const bm=new Map(base.months.map(x=>[x.key,x]));
 for(const l of local.months){
  const b=bm.get(l.key),i=result.months.findIndex(x=>x.key===l.key);
  if(!b){if(i<0)result.months.push(copy(l));else result.months[i]=fields({},l,result.months[i]);}
  else if(i>=0)result.months[i]=fields(b,l,result.months[i]);
  else if(!same(b,l))result.months.push(copy(l));
 }
 const be=new Map(base.expenses.map(x=>[String(x.id),x])),le=new Map(local.expenses.map(x=>[String(x.id),x]));
 result.expenses=result.expenses.filter(x=>!(be.has(String(x.id))&&!le.has(String(x.id))));
 for(const [id,l] of le){
  const b=be.get(id);if(same(b,l))continue;
  const i=result.expenses.findIndex(x=>String(x.id)===id);
  if(i<0)result.expenses.push(copy(l));else result.expenses[i]=fields(b||{},l,result.expenses[i]);
 }
 for(const k of ['expenseCategories','expenseCategoryBudgets'])if(!same(base[k],local[k])&&local[k])result[k]=fields(base[k],local[k],remote[k]);
 return result;
}
function savedAt(x){const t=Date.parse(x?.updatedAt||'');return Number.isFinite(t)?t:0}
function firstMerge(local,remote){
 const plan=reconciliation(local,remote);
 // No common ancestor: retain remote-only records. A genuinely newer local snapshot
 // may replace populated fields, but missing/default fields never erase history.
 const newer=savedAt(local)>savedAt(remote);
 for(const ch of plan.choices){
  if(ch.label.startsWith('Kategória')||ch.label.startsWith('Keret')){
   if(newer&&remote.expenseCategories&&remote.expenseCategoryBudgets)ch.apply();
  }else if(ch.selected||newer||ch.label.startsWith('Kiadás')&&ch.remote===null)ch.apply();
 }
 return plan.result;
}
async function syncRead(){
 if(!accountVerified||w.canAutoApplyOneDrive?.()===false)return;
 return syncNow(false);
}
async function syncNow(fromSave=false){
 if(!accountVerified)return false;
 await prepareStorage();
 const rev=generation,before=localStorage.getItem(LOCAL_DATA),remote=await meta(),s=snapshot();
 if(rev!==generation||!accountVerified||before!==localStorage.getItem(LOCAL_DATA))return false;
 if(s&&s.id===remote.id&&s.etag===remote.eTag&&clean()){
  baseline={id:remote.id,etag:remote.eTag};writeEnabled=true;report('🟢 OneDrive szinkron rendben.');void restorePhotos(JSON.parse(before||'{}').months||[]);return true;
 }
 const cloud=valid(await (await bodyOf(remote)).json());
 const local=before?valid(JSON.parse(before)):null;
 let merged=cloud;
 if(local&&!clean()){
  if(s?.local&&s.id===remote.id){
   merged=changedFields(valid(JSON.parse(s.local)),local,cloud);
  }else merged=firstMerge(local,cloud);
 }
 // Compare business data, not UI/cache metadata.
 const next=valid(payloadView(merged));const cv=payloadView(cloud);
 let after=remote;
 if(rev!==generation||!accountVerified||before!==localStorage.getItem(LOCAL_DATA)||(!fromSave&&w.canAutoApplyOneDrive?.()===false))return false;
 if(!same(next,cv)){
  await backup(cloud);
  const live=await meta();
  if(live.id!==remote.id||live.eTag!==remote.eTag||rev!==generation||before!==localStorage.getItem(LOCAL_DATA))return false;
  next.version=local?.version||cloud.version;next.updatedAt=new Date().toISOString();
  // Upload a newly saved meter image before publishing its JSON pointer.
  for(const m of next.months){
   const lm=local?.months.find(x=>x.key===m.key),cm=cloud.months.find(x=>x.key===m.key);
   if(lm?.meterPhotoDataUrl&&m.meterPhotoFile&&m.meterPhotoAt===lm.meterPhotoAt&&m.meterPhotoAt!==cm?.meterPhotoAt){
    baseline={id:live.id,etag:live.eTag};writeEnabled=true;
    if(await uploadPhotoData(m.key,lm.meterPhotoDataUrl)!==true)throw Error('Mérőóra-fotó mentése sikertelen');
   }
  }
  if(rev!==generation||!accountVerified||before!==localStorage.getItem(LOCAL_DATA))return false;
  const uploaded=await uploadSession('/me/drive/items/'+encodeURIComponent(live.id)+'/createUploadSession',new TextEncoder().encode(JSON.stringify(next)),live.eTag);
  after=await meta();const readback=valid(await (await bodyOf(after)).json());
  if(!same(readback,next)||uploaded.id&&uploaded.id!==after.id)throw Error('Felhő visszaellenőrzése eltér');
 }else{
  const live=await meta();if(live.id!==remote.id||live.eTag!==remote.eTag)return false;
 }
 if(rev!==generation||!accountVerified||before!==localStorage.getItem(LOCAL_DATA))return false;
 if(!fromSave&&w.canAutoApplyOneDrive?.()===false)return false;
 const applied=same(next,cv)?cloud:next;
 if(!same(payloadView(local),payloadView(applied))){
  await backup();
  if(rev!==generation||!accountVerified||before!==localStorage.getItem(LOCAL_DATA))return false;
  if(w.applyOneDriveData(applied)!==true)throw Error('Adatbetöltés sikertelen');
 }
 baseline={id:after.id,etag:after.eTag};writeEnabled=true;await remember();
 report('🟢 OneDrive szinkron rendben.');void restorePhotos(applied.months);return true;
}
function refreshRead(){serial=serial.catch(()=>{}).then(syncRead).catch(e=>{writeEnabled=false;report('🟠 Szinkron ellenőrzés: '+description(e))});}
async function downloadData(){return syncNow(true)}
async function restorePhotos(months){
 const rev=generation,etag=baseline?.etag;
 let count=0;
 for(const m of months){
  if(!m.meterPhotoFile||m.meterPhotoDataUrl||!/^20\d{2}-(0[1-9]|1[0-2])$/.test(m.key))continue;
  try{
   const item=await graph(PHOTO_FOLDER+'/'+m.key+'_meter.jpg');
   const blob=await (await bodyOf(item)).blob();if(blob.size>8000000)continue;
   const data=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=()=>reject(reader.error);reader.readAsDataURL(blob)});
   if(rev!==generation||!accountVerified||baseline?.etag!==etag)return;
   const current=JSON.parse(localStorage.getItem(LOCAL_DATA)||'{}').months?.find(x=>x.key===m.key);
   if(!current||current.meter!==m.meter||current.meterPhotoFile!==m.meterPhotoFile||current.meterPhotoAt!==m.meterPhotoAt||current.meterPhotoDataUrl)continue;
   if(w.applyOneDriveMeterPhoto)w.applyOneDriveMeterPhoto(m.key,data);count++;
  }catch(e){/* missing individual photo must never stop financial data import */}
 }
 if(count)report(count+' mérőóra-fotó visszatöltve.');
}
async function currentBaseline(){
 if(!baseline?.id||!baseline.etag)throw Error('Először töltsd le az éles OneDrive-adatokat!');
 const live=await meta();if(live.id!==baseline.id||live.eTag!==baseline.etag){writeEnabled=false;throw Error('Ütközés: a OneDrive-fájl közben megváltozott. Feltöltés letiltva, a helyi adatok megmaradnak.');}return live;
}
async function uploadSession(path,bytes,etag){
 // OneDrive's upload session supports optimistic concurrency with If-Match.
 const session=await graph(path,{method:'POST',headers:{'Content-Type':'application/json',...(etag?{'If-Match':etag}:{'If-None-Match':'*'})},body:JSON.stringify({item:{'@microsoft.graph.conflictBehavior':etag?'replace':'fail'}})});
 if(!session.uploadUrl||!session.uploadUrl.startsWith('https://'))throw Error('OneDrive feltöltési munkamenet nem elérhető.');
 const res=await fetch(session.uploadUrl,{method:'PUT',headers:{'Content-Range':`bytes 0-${bytes.byteLength-1}/${bytes.byteLength}`,'Content-Length':String(bytes.byteLength)},body:bytes});
 if(!res.ok||res.status===202)throw Error('OneDrive feltöltés sikertelen: HTTP '+res.status);
 return res.json();
}
function queued(){
 serial=serial.catch(()=>{}).then(()=>syncNow(true));
 return serial.catch(e=>{report('🔴 OneDrive kapcsolat: '+description(e));return false;});
}
function autoUploadData(){
 if(!accountVerified){report('Helyi mentés kész. Microsoft belépés szükséges.');return;}
 clearTimeout(timer);timer=setTimeout(()=>{void queued()},400);
}
async function photoFolder(){
 try{return await graph(PHOTO_FOLDER)}catch(e){
  if(!description(e).includes('404'))throw e;
  return graph(ROOT_FOLDER+':/children',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name:'meter_photos',folder:{},'@microsoft.graph.conflictBehavior':'fail'})});
 }
}
async function uploadPhotoData(month,picture){
 try{
  if(!writeEnabled)throw Error('OneDrive kapcsolat nem aktív.');
  if(!/^20\d{2}-(0[1-9]|1[0-2])$/.test(month)||!/^data:image\/jpeg;base64,/.test(picture))throw Error('Érvénytelen fotó / hónap.');
  await currentBaseline();const folder=await photoFolder(),name=month+'_meter.jpg';
  let previous=null;try{previous=await graph('/me/drive/items/'+encodeURIComponent(folder.id)+':/'+name)}catch(e){if(!description(e).includes('404'))throw e;}
  const bytes=new Uint8Array(await (await fetch(picture)).arrayBuffer());if(bytes.byteLength>8000000)throw Error('Fotó túl nagy.');
  const path=previous?'/me/drive/items/'+encodeURIComponent(previous.id)+'/createUploadSession':'/me/drive/items/'+encodeURIComponent(folder.id)+':/'+name+':/createUploadSession';
  await uploadSession(path,bytes,previous?.eTag);return true;
 }catch(e){report('Fotómentés elmaradt: '+description(e));return false;}
}
function signOut(notify=true){generation++;try{sessionStorage.removeItem(SESSION_KEY)}catch(_){}clearTimeout(timer);pending=null;credentials=null;baseline=null;writeEnabled=false;accountVerified=false;showAccount(null);if(notify)report('Microsoft-kapcsolat bontva, helyi adatok maradtak.');}
w.OneDriveBridge={signIn:()=>signIn().catch(e=>report(description(e))),signOut,downloadData:()=>queued(),uploadData:()=>queued(),autoUploadData,uploadPhotoData,autoUploadPhotoData:()=>{}};
w.SHO_LAKAS_WEB_PILOT={get hasCloudBaseline(){return !!baseline},get cloudWriteEnabled(){return writeEnabled},get accountVerified(){return accountVerified},get redirectUri(){return uri()},clientId:APP_ID};
w.addEventListener('DOMContentLoaded',()=>{void prepareStorage().then(consumeRedirect).catch(e=>report('OneDrive: '+description(e)))});
w.addEventListener('focus',refreshRead);w.document.addEventListener('visibilitychange',()=>{if(!w.document.hidden)refreshRead()});
w.setInterval(()=>{if(!w.document.hidden&&accountVerified)refreshRead()},60000);
})(window);
