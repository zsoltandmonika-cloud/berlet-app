'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),test=require('node:test');
const src=fs.readFileSync(path.join(__dirname,'../admin-backup/backup-admin-v1.js'),'utf8');
const specs={
 dropbox:['PARTIAL_RESTIC_READ_DATA_AND_FULL_FILE_RESTORE_VERIFIED','sho-partial-','snapshot_ids'],
 git_edge:['GIT_EDGE_PARTIAL_RESTIC_READBACK_AND_RESTORE_VERIFIED','sho-git-edge-','snapshot_id'],
 database:['LOGICAL_POSTGRES_READONLY_DATA_RESTIC_SHA256_RESTORE_PASS','sho-db-logical-','snapshot_id'],
 schema:['POSTGRES_SCHEMA_CATALOG_RESTIC_SHA256_RESTORE_PASS','sho-postgres-schema-catalog-','snapshot_id'],
 storage:['STORAGE_RESTIC_READ_DATA_FULL_SHA256_RESTORE_PASS','sho-supabase-storage-','snapshot'],
 native:['NATIVE_POSTGRES_ARCHIVE_SHA256_AND_DECODE_PASS','sho-native-postgres-','snapshot_id']
};
function fixture(version=2){
 const components={},statuses={};let i=0;
 for(const [k,[status,prefix,field]] of Object.entries(specs)){
  if(version===1&&k==='native')continue;i++;
  const id='20261129T12000'+i+'Z-123',sid=String(i).repeat(64);
  components[k]={backup_id:id,snapshot_id:sid,verification:status};
  statuses[id]={backup_id:id,tag:prefix+id,status,full_system:false,[field]:field==='snapshot_ids'?[sid]:sid};
  if(k==='native')Object.assign(statuses[id],{native_pg_dump:true,archive_decode_verified:true,role_passwords_included:false,managed_database_restore_tested:false,required_table_counts:{public:70,auth:27,storage:10},files:{'database.dump':{bytes:8,sha256:'a'.repeat(64)},'roles.sql':{bytes:4,sha256:'b'.repeat(64)}}});
 }
 return {c:{format:version,run_id:'123',run_attempt:'1',verified_at_utc:'2026-11-29T12:10:00Z',status:version===2?'ALL_SIX_COMPONENT_ARCHIVES_VERIFIED':'ALL_FIVE_COMPONENT_ARCHIVES_VERIFIED',full_system:false,consistent_db_snapshot:false,end_to_end_restore_tested:false,components},statuses};
}
function harness({wrongDrive=false,invalid=false,version=2}={}){
 const {c,statuses}=fixture(version);
 if(invalid)statuses[c.components.storage.backup_id].snapshot='0'.repeat(64);
 class Node{constructor(){this.value='';this.textContent='';this.children=[];this.disabled=false;this.handlers={}}append(...x){this.children.push(...x)}replaceChildren(){this.children=[]}addEventListener(k,f){this.handlers[k]=f}}
 const ids=['drivePin','refresh','prepare','restoreId','restoreOutput','coverage','lastVerified','snapshotCount','runnerState','status','stagingRuns','backups','authHelp'];
 const nodes=Object.fromEntries(ids.map(k=>[k,new Node()]));
 const local=new Map([['sh9-book-ms-config-v2',JSON.stringify({account:'test@example.invalid',clientId:'fixture'})],['sho-backup-drive-pin-v1','TESTDRIVE']]);
 const session=new Map([['sh9-book-ms-access-v2',JSON.stringify({account:'test@example.invalid',clientId:'fixture',accessToken:'FIXTURE_ONLY',expires:Date.now()+3600000})]]);
 const requests=[];
 const storage=m=>({getItem:k=>m.get(k)||null,setItem:(k,v)=>m.set(k,v)});
 const w={localStorage:storage(local),sessionStorage:storage(session),confirm:()=>true,fetch:async(url,opt)=>{
  requests.push({url,method:opt.method,headers:opt.headers,credentials:opt.credentials});const u=new URL(url),p=u.pathname;
  if(u.hostname==='fixture.files.1drv.com'){
   const v=p==='/checkpoint'?c:statuses[p.slice(1)];
   return {ok:true,text:async()=>JSON.stringify(v)};
  }
  let v;if(p.endsWith('/me/drive'))v={id:wrongDrive?'WRONGDRIVE':'TESTDRIVE'};
  else if(p.includes('golden-checkpoints:/children'))v={value:[{name:'123-1',folder:{}}]};
  else if(p.includes('golden-checkpoints/123-1/checkpoint.json:'))v={name:'checkpoint.json',file:{},size:2048,'@microsoft.graph.downloadUrl':'https://fixture.files.1drv.com/checkpoint'};
  else if(p.includes('status.json:')){const id=p.split('/').at(-2);v={name:'status.json',file:{},size:2048,'@microsoft.graph.downloadUrl':'https://fixture.files.1drv.com/'+id}}
  else throw Error('unexpected route');
  return {ok:true,json:async()=>v};
 }};
 vm.runInNewContext(src,{window:w,document:{getElementById:k=>nodes[k],createElement:()=>new Node()},URL});
 return {api:w.HH_BACKUP_ADMIN_V1,nodes,requests,c,statuses};
}
test('V2 requires each of six independently referenced evidence records',async()=>{
 const h=harness();await h.api.refresh();assert.equal(h.nodes.coverage.textContent,'6 / 6',h.nodes.status.textContent);assert.equal(h.nodes.snapshotCount.textContent,'1 / 1');
 assert.equal(h.nodes.stagingRuns.children.length,6);assert.ok(h.requests.every(x=>x.method==='GET'));assert.ok(h.requests.filter(x=>x.url.startsWith('https://fixture.files.1drv.com/')).every(x=>!x.headers&&x.credentials==='omit'));assert.equal(h.requests.filter(x=>x.url.startsWith('https://fixture.files.1drv.com/')).length,7);
 assert.ok(h.requests.some(x=>x.url.includes('native-postgres-runs')));
 h.nodes.backups.children[0].children[1].handlers.click();h.nodes.prepare.handlers.click();assert.match(h.nodes.restoreOutput.textContent,/restore NEM indult/);
});
test('historical V1 remains five components, not six',async()=>{const h=harness({version:1});await h.api.refresh();assert.equal(h.nodes.coverage.textContent,'5 / 6');});
test('mismatched evidence never passes',async()=>{const h=harness({invalid:true});await h.api.refresh();assert.equal(h.nodes.coverage.textContent,'– / 6');assert.equal(h.nodes.snapshotCount.textContent,'0 / 1');assert.equal(h.nodes.backups.children[0].children[1].disabled,true)});
test('wrong drive cannot read backup folders',async()=>{const h=harness({wrongDrive:true});await h.api.refresh();assert.equal(h.requests.length,1);assert.equal(h.nodes.runnerState.textContent,'Nem igazolt')});
test('reject incorrect run IDs, duplicate snapshots, false full-system and bad native manifest',()=>{const h=harness();assert.ok(h.api.validateCheckpoint(h.c,'123-1'));h.c.full_system=true;assert.equal(h.api.validateCheckpoint(h.c,'123-1'),null);h.c.full_system=false;assert.equal(h.api.validateCheckpoint(h.c,'123-2'),null);const a=h.c.components.native,s=h.statuses[a.backup_id];s.archive_decode_verified=false;assert.equal(h.api.validateStatus(s,a.backup_id,'native',a.snapshot_id),false);h.c.components.storage.snapshot_id=a.snapshot_id;assert.equal(h.api.validateCheckpoint(h.c,'123-1'),null)});
test('no account identity or privileged dispatcher credential in source',()=>{assert.doesNotMatch(src,/EXPECTED_ACCOUNT|EXPECTED_DRIVE|SHO_RESTIC_PASSWORD|SHO_GITHUB_READ_TOKEN|method:\s*['"]POST/);});
