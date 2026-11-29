/* V5: read-only checkpoint viewer. No embedded account identity or privileged credentials. */
(function(w,d){
'use strict';
const API='https://graph.microsoft.com/v1.0/';
const PIN='sho-backup-drive-pin-v1',CFG='sh9-book-ms-config-v2',SESSION='sh9-book-ms-access-v2';
const HEX=/^[a-f0-9]{64}$/, RUN=/^\d{8}T\d{6}Z-[1-9]\d{0,17}$/, CP=/^[1-9]\d{0,17}-[1-9]\d{0,7}$/;
const ROOT='/me/drive/root:/SHO/Backups/';
const formats=Object.freeze({
 dropbox:['Dropbox Vault','PARTIAL_RESTIC_READ_DATA_AND_FULL_FILE_RESTORE_VERIFIED','sho-partial-','snapshot_ids','partial-first-capture.yml'],
 git_edge:['GitHub & Edge Functions','GIT_EDGE_PARTIAL_RESTIC_READBACK_AND_RESTORE_VERIFIED','sho-git-edge-','snapshot_id','capture-git-edge.yml'],
 database:['PostgreSQL · logikai adatok','LOGICAL_POSTGRES_READONLY_DATA_RESTIC_SHA256_RESTORE_PASS','sho-db-logical-','snapshot_id','capture-supabase-db-only.yml'],
 schema:['PostgreSQL · séma és jogosultság','POSTGRES_SCHEMA_CATALOG_RESTIC_SHA256_RESTORE_PASS','sho-postgres-schema-catalog-','snapshot_id','capture-supabase-schema-catalog.yml'],
 storage:['Supabase Storage','STORAGE_RESTIC_READ_DATA_FULL_SHA256_RESTORE_PASS','sho-supabase-storage-','snapshot','capture-supabase-storage.yml'],
 native:['Natív PostgreSQL','NATIVE_POSTGRES_ARCHIVE_SHA256_AND_DECODE_PASS','sho-native-postgres-','snapshot_id','native-postgres-backup.yml']
});
const verified=new Map(),el=id=>d.getElementById(id);
const text=(id,value)=>{const n=el(id);if(n)n.textContent=String(value)};
const get=(store,k)=>{try{return store.getItem(k)}catch(_){return null}};
const json=(store,k)=>{try{return JSON.parse(get(store,k)||'null')}catch(_){return null}};
const put=(store,k,v)=>{try{store.setItem(k,v)}catch(_){}};
const positive=n=>Number.isSafeInteger(n)&&n>0;
const exact=(obj,keys)=>obj&&typeof obj==='object'&&!Array.isArray(obj)&&Object.keys(obj).sort().join('|')===keys.slice().sort().join('|');
function auth(){
 const cfg=json(w.localStorage,CFG),s=json(w.sessionStorage,SESSION);
 if(!cfg?.account||!s?.account||String(cfg.account).toLowerCase()!==String(s.account).toLowerCase()||
    !cfg.clientId||cfg.clientId!==s.clientId||typeof s.accessToken!=='string'||!s.accessToken||
    !Number.isFinite(s.expires)||s.expires<Date.now()+45000)
  throw Error('A megfelelő Microsoft-fiókkal előbb nyisd meg és csatlakoztasd a SHO Book Studiót.');
 return s.accessToken;
}
async function graph(path,token){
 const u=new URL(path.startsWith('/')?path.slice(1):path,API);
 if(u.origin!=='https://graph.microsoft.com'||!u.pathname.startsWith('/v1.0/')||u.username||u.password)
  throw Error('Nem engedélyezett Graph-hivatkozás.');
 const r=await w.fetch(u.toString(),{method:'GET',headers:{Authorization:'Bearer '+token},cache:'no-store',redirect:'error'});
 if(!r.ok)throw Error('OneDrive-olvasási hiba: HTTP '+r.status);
 return r.json();
}
function node(tag,cls,value){
 const n=d.createElement(tag);if(cls)n.className=cls;if(value!==undefined)n.textContent=value;return n;
}
function clear(id){el(id)?.replaceChildren()}
function timestamp(v){const t=new Date(v);return Number.isFinite(t.getTime())?t.toLocaleString('hu-HU',{timeZone:'Europe/Budapest'}):'Ismeretlen'}
function validRun(id){
 if(typeof id!=='string'||!RUN.test(id))return false;
 const a=id.slice(0,16),iso=a.slice(0,4)+'-'+a.slice(4,6)+'-'+a.slice(6,8)+'T'+a.slice(9,11)+':'+a.slice(11,13)+':'+a.slice(13,15)+'Z';
 const t=new Date(iso);
 return Number.isFinite(t.getTime())&&t.toISOString().slice(0,19)===iso.slice(0,19);
}
function nativeValid(s){
 return s.native_pg_dump===true&&s.archive_decode_verified===true&&s.role_passwords_included===false&&s.managed_database_restore_tested===false&&
  exact(s.required_table_counts,['public','auth','storage'])&&Object.values(s.required_table_counts).every(positive)&&
  exact(s.files,['database.dump','roles.sql'])&&Object.values(s.files).every(m=>positive(m?.bytes)&&HEX.test(m?.sha256||''));
}
function validateStatus(s,id,key,expected){
 const f=formats[key];if(!f||!s||!validRun(id)||s.backup_id!==id||s.full_system!==false||s.status!==f[1]||s.tag!==f[2]+id)return false;
 const ids=f[3]==='snapshot_ids'?s[f[3]]:[s[f[3]]];
 return Array.isArray(ids)&&ids.length===1&&typeof ids[0]==='string'&&HEX.test(ids[0])&&ids[0]===expected&&
 (key!=='native'||nativeValid(s));
}
function validateCheckpoint(c,folder){
 if(!c||!CP.test(folder)||typeof c.run_id!=='string'||typeof c.run_attempt!=='string'||
    c.run_id+'-'+c.run_attempt!==folder||c.full_system!==false||c.end_to_end_restore_tested!==false||
    c.consistent_db_snapshot!==false||!Number.isFinite(Date.parse(c.verified_at_utc)))return null;
 const keys=Object.keys(formats).filter(k=>c.format===2||k!=='native');
 if(![1,2].includes(c.format)||c.status!==(c.format===2?'ALL_SIX_COMPONENT_ARCHIVES_VERIFIED':'ALL_FIVE_COMPONENT_ARCHIVES_VERIFIED')||
    !exact(c.components,keys))return null;
 const ids=new Set(),snapshots=new Set();
 for(const k of keys){const a=c.components[k];
  if(!a||!validRun(a.backup_id)||!a.backup_id.endsWith('-'+c.run_id)||a.verification!==formats[k][1]||
     typeof a.snapshot_id!=='string'||!HEX.test(a.snapshot_id)||ids.has(a.backup_id)||snapshots.has(a.snapshot_id))return null;
  ids.add(a.backup_id);snapshots.add(a.snapshot_id);
 }
 return c;
}
async function readFile(folder,file,token){
 // Fixed file paths; only strictly validated run/checkpoint identifiers enter these paths.
 const meta=await graph(ROOT+folder+'/'+file+':?$select=id,name,size,file,@microsoft.graph.downloadUrl',token);
 if(meta?.name!==file||!meta.file||!positive(meta.size)||meta.size>65536)throw Error('Érvénytelen státuszfájl.');
 // Graph /content redirects with Authorization and can fail CORS in browser.
 // Use the short-lived Microsoft download URL immediately, without bearer or cookies.
 const raw=meta['@microsoft.graph.downloadUrl'];
 if(typeof raw!=='string')throw Error('Státuszfájl letöltése nem elérhető.');
 const u=new URL(raw);
 if(u.protocol!=='https:'||u.username||u.password||u.port||
    !/(^|\.)(1drv\.com|sharepoint\.com|onedrive\.live\.com|storage\.live\.com)$/i.test(u.hostname))
  throw Error('Nem engedélyezett OneDrive letöltési cím.');
 const r=await w.fetch(u.href,{method:'GET',credentials:'omit',cache:'no-store',referrerPolicy:'no-referrer',redirect:'error'});
 if(!r.ok)throw Error('Státuszfájl nem olvasható.');
 const body=await r.text();
 if(!body||body.length>65536)throw Error('Érvénytelen státuszfájl méret.');
 return JSON.parse(body);
}
async function checkFolder(folder,token){
 try{
  const c=validateCheckpoint(await readFile('golden-checkpoints/'+folder,'checkpoint.json',token),folder);
  if(!c)return null;
  const checks=await Promise.all(Object.entries(c.components).map(async([k,a])=>{
   const base=k==='native'?'native-postgres-runs':'restic-partial-runs';
   return validateStatus(await readFile(base+'/'+a.backup_id,'status.json',token),a.backup_id,k,a.snapshot_id);
  }));
  return checks.every(Boolean)?c:null;
 }catch(_){return null}
}
function select(id){if(!verified.has(id))return;el('restoreId').value=id;el('prepare').disabled=false;el('restoreOutput').hidden=true}
function link(label,workflow){
 const a=node('a','btn secondary monitor-manual',label);
 a.href='https://github.com/zsoltandmonika-cloud/SHO-Backup-Runner/actions/workflows/'+workflow;
 a.target='_blank';a.rel='noopener noreferrer';return a;
}
function render(latest,history){
 clear('stagingRuns');clear('backups');
 for(const [key,f] of Object.entries(formats)){
  const a=latest?.components?.[key],row=node('div','snapshot monitor-item'),detail=node('div');
  detail.append(node('strong','',f[0]),node('small',a?'':'warn',a?'✓ Igazolt komponens · '+a.snapshot_id.slice(0,8):'Nincs igazolt V2 komponens'));
  row.append(detail,link('Kézi indítás GitHubon',f[4]));el('stagingRuns').append(row);
 }
 for(const item of history){
  const row=node('div','snapshot'),detail=node('div');
  detail.append(node('strong','',item.id),node('small',item.c?'status':'warn',item.c?'✓ V'+item.c.format+' · '+Object.keys(item.c.components).length+'/6 · '+timestamp(item.c.verified_at_utc):'Nem igazolt vagy nem olvasható'));
  const b=node('button','secondary','Recovery terv');b.type='button';b.disabled=!item.c;
  if(item.c)b.addEventListener('click',()=>select(item.id));
  row.append(detail,b);el('backups').append(row);
 }
 if(!history.length)el('backups').append(node('p','muted','Nincs megvizsgált checkpoint.'));
}
async function refresh(){
 const b=el('refresh');if(b.disabled)return;b.disabled=true;
 verified.clear();el('restoreId').value='';el('prepare').disabled=true;el('restoreOutput').hidden=true;
 text('coverage','– / 6');text('lastVerified','Ellenőrzés...');text('snapshotCount','–');text('runnerState','Ellenőrzés...');text('status','OneDrive ellenőrzés folyamatban...');
 render(null,[]);
 try{
  const pin=el('drivePin').value.trim();
  if(!/^[A-Za-z0-9!_-]{8,160}$/.test(pin))throw Error('Add meg a saját mentési OneDrive azonosítóját.');
  const token=auth(),drive=await graph('/me/drive?$select=id',token);
  if(typeof drive.id!=='string'||drive.id.toLowerCase()!==pin.toLowerCase())throw Error('Nem a rögzített mentési OneDrive-hoz kapcsolódtál.');
  put(w.localStorage,PIN,pin);text('runnerState','Olvasás OK');
  let next=ROOT+'golden-checkpoints:/children?$select=name,folder&$top=200',pages=0;
  const all=[];
  while(next&&pages<12){const page=await graph(next,token);
   if(!Array.isArray(page.value))throw Error('Hiányos OneDrive lista.');
   all.push(...page.value);next=typeof page['@odata.nextLink']==='string'?page['@odata.nextLink']:null;pages++;
  }
  if(next)throw Error('A checkpointlista nem teljes.');
  const folders=[...new Set(all.filter(v=>v?.folder&&typeof v.name==='string'&&CP.test(v.name)).map(v=>v.name))];
  folders.sort((a,b)=>{const [ar,aa]=a.split('-').map(BigInt),[br,ba]=b.split('-').map(BigInt);return ar===br?(aa===ba?0:aa>ba?-1:1):ar>br?-1:1});
  const chosen=folders.slice(0,12),history=[];
  for(const id of chosen){const c=await checkFolder(id,token);history.push({id,c});if(c)verified.set(id,c)}
  const last=history.find(x=>x.c),latest=last?.c;
  render(latest,history);
  text('coverage',latest?Object.keys(latest.components).length+' / 6':'– / 6');
  text('lastVerified',latest?timestamp(latest.verified_at_utc):'Nincs igazolt');
  text('snapshotCount',verified.size+' / '+chosen.length);
  text('status',latest?'✓ Legutolsó igazolt checkpoint: '+last.id+'. '+(history[0]?.id!==last.id?'Az újabb checkpoint nem igazolt. ':'')+'Komponensmentés, NEM teljes alkalmazás-restore.':'Nincs ellenőrizhető checkpoint. Ez nem igazolja a mentések hiányát.');
  text('authHelp','A rögzített OneDrive olvasható. A státuszfájlok egyezése ellenőrizve, a Restic-fájlokat a runner validálta.');
 }catch(e){text('runnerState','Nem igazolt');text('lastVerified','Nem igazolt');text('status','⚠️ '+String(e?.message||e));}
 finally{b.disabled=false}
}
function prepare(){
 const id=el('restoreId').value,c=verified.get(id);if(!c)return;
 if(!w.confirm('Csak izolált helyreállítási terv készül. Folytatod?'))return;
 const lines=['Checkpoint: '+id,'OneDrive / SHO / Backups / restic-partial-v1',...Object.entries(c.components).map(([k,a])=>formats[k][0]+': '+a.snapshot_id),
 '1. A titkosított snapshotokat külön, hozzáférésvédett környezetbe állítsd vissza.','2. Ellenőrizd a fájlokat, a natív adatbázis-visszaállítást és az alkalmazásfüggőségeket.',
 '3. Az éles rendszerhez külön jóváhagyás szükséges.','CSAK TERV – restore NEM indult.'];
 el('restoreOutput').textContent=lines.join('\n');el('restoreOutput').hidden=false;
}
el('drivePin').value=get(w.localStorage,PIN)||'';
el('refresh').addEventListener('click',refresh);el('prepare').addEventListener('click',prepare);
w.HH_BACKUP_ADMIN_V1=Object.freeze({version:'5',refresh,validateCheckpoint,validateStatus,restoreMode:'plan-only'});
})(window,document);
