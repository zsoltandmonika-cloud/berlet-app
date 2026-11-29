/* No real account data or tokens. Browser-only synthetic QA. */
'use strict';
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const formats={
 dropbox:['PARTIAL_RESTIC_READ_DATA_AND_FULL_FILE_RESTORE_VERIFIED','sho-partial-','snapshot_ids'],
 git_edge:['GIT_EDGE_PARTIAL_RESTIC_READBACK_AND_RESTORE_VERIFIED','sho-git-edge-','snapshot_id'],
 database:['LOGICAL_POSTGRES_READONLY_DATA_RESTIC_SHA256_RESTORE_PASS','sho-db-logical-','snapshot_id'],
 schema:['POSTGRES_SCHEMA_CATALOG_RESTIC_SHA256_RESTORE_PASS','sho-postgres-schema-catalog-','snapshot_id'],
 storage:['STORAGE_RESTIC_READ_DATA_FULL_SHA256_RESTORE_PASS','sho-supabase-storage-','snapshot'],
 native:['NATIVE_POSTGRES_ARCHIVE_SHA256_AND_DECODE_PASS','sho-native-postgres-','snapshot_id']
};
const components={},statuses={};let i=0;
for(const [k,[status,prefix,field]] of Object.entries(formats)){
 i++;const id='20261129T12000'+i+'Z-123',sid=String(i).repeat(64);
 components[k]={backup_id:id,snapshot_id:sid,verification:status};
 statuses[id]={backup_id:id,tag:prefix+id,status,full_system:false,[field]:field==='snapshot_ids'?[sid]:sid};
 if(k==='native')Object.assign(statuses[id],{native_pg_dump:true,archive_decode_verified:true,role_passwords_included:false,managed_database_restore_tested:false,required_table_counts:{public:70,auth:27,storage:10},files:{'database.dump':{bytes:8,sha256:'a'.repeat(64)},'roles.sql':{bytes:4,sha256:'b'.repeat(64)}}});
}
const checkpoint={format:2,run_id:'123',run_attempt:'1',verified_at_utc:'2026-11-29T12:10:00Z',status:'ALL_SIX_COMPONENT_ARCHIVES_VERIFIED',full_system:false,consistent_db_snapshot:false,end_to_end_restore_tested:false,components};
(async()=>{
 const browser=await chromium.launch({headless:true});
 const out=process.env.SHO_PREVIEW_DIR||'backup-center-preview';fs.mkdirSync(out,{recursive:true});
 try{
 for(const [name,width,height] of [['mobile',412,915],['desktop',1440,900]]){
  const ctx=await browser.newContext({viewport:{width,height},deviceScaleFactor:1});
  await ctx.addInitScript(()=>{
   localStorage.setItem('sh9-book-ms-config-v2',JSON.stringify({account:'test@example.invalid',clientId:'fixture'}));
   localStorage.setItem('sho-backup-drive-pin-v1','TESTDRIVE');
   sessionStorage.setItem('sh9-book-ms-access-v2',JSON.stringify({account:'test@example.invalid',clientId:'fixture',accessToken:'FIXTURE_ONLY',expires:Date.now()+3600000}));
  });
  const errors=[],requests=[];let mismatch=false;
  await ctx.route('**/*',async route=>{
   const req=route.request(),u=new URL(req.url()),p=u.pathname;
   if(u.hostname==='127.0.0.1')return route.continue();
   if(req.method()==='OPTIONS'&&u.hostname==='graph.microsoft.com')return route.fulfill({status:204,headers:{'access-control-allow-origin':'*','access-control-allow-headers':'authorization','access-control-allow-methods':'GET, OPTIONS'}});
   requests.push({host:u.hostname,method:req.method(),authorization:req.headers().authorization});
   if(req.method()!=='GET')return route.abort();
   let data;
   if(u.hostname==='graph.microsoft.com'){
    if(p.endsWith('/me/drive'))data={id:'TESTDRIVE'};
    else if(p.includes('golden-checkpoints:/children'))data={value:[{name:'123-1',folder:{}}]};
    else if(p.includes('checkpoint.json:'))data={name:'checkpoint.json',file:{},size:2048,'@microsoft.graph.downloadUrl':'https://fixture.files.1drv.com/checkpoint'};
    else if(p.includes('status.json:')){const id=p.split('/').at(-2);data={name:'status.json',file:{},size:2048,'@microsoft.graph.downloadUrl':'https://fixture.files.1drv.com/'+id};}
   }else if(u.hostname==='fixture.files.1drv.com'){
    data=p==='/checkpoint'?checkpoint:statuses[p.slice(1)];
    if(mismatch&&p.slice(1)===components.storage.backup_id)data={...data,snapshot:'0'.repeat(64)};
   }
   if(!data)return route.abort();
   return route.fulfill({status:200,contentType:'application/json',headers:{'access-control-allow-origin':'*'},body:JSON.stringify(data)});
  });
  const page=await ctx.newPage();page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
  await page.goto('http://127.0.0.1:8765/healthhub/admin-backup/index.html');
  await page.locator('#refresh').click();
  await page.waitForFunction(()=>document.querySelector('#coverage').textContent==='6 / 6');
  assert.equal(await page.locator('#stagingRuns .monitor-item').count(),6);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,'horizontal overflow');
  assert.equal(await page.locator('#prepare').isDisabled(),true);
  await page.screenshot({path:path.join(out,name+'.png'),fullPage:true});
  await page.locator('#backups button').first().click();await page.locator('#prepare').click();
  assert.match(await page.locator('#restoreOutput').textContent(),/restore NEM indult/);
  mismatch=true;await page.locator('#refresh').click();
  await page.waitForFunction(()=>document.querySelector('#snapshotCount').textContent==='0 / 1');
  assert.equal(await page.locator('#prepare').isDisabled(),true);
  assert.equal(await page.locator('#backups button').first().isDisabled(),true);
  assert.equal(errors.length,0);
  assert.ok(requests.every(x=>x.method==='GET'));
  assert.ok(requests.filter(x=>x.host==='fixture.files.1drv.com').every(x=>!x.authorization));
  console.log('PASS: '+name+' viewport, no overflow, validated evidence, isolated plan, mismatch rejected, read-only requests');
  await ctx.close();
 }
 }finally{await browser.close()}
})().catch(err=>{console.error(err.message);process.exitCode=1});
