// Private, local-only numeric performance telemetry. No prompt, response, URL, credential or profile logging.
import {mkdirSync,appendFileSync,readdirSync,readFileSync,unlinkSync,statSync,writeFileSync,renameSync,realpathSync,existsSync} from 'node:fs';
import {randomBytes,createHash} from 'node:crypto';
import {createInterface} from 'node:readline/promises';
import {join,resolve} from 'node:path';
import {homedir} from 'node:os';
import {spawnSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
export function cleanMetrics(raw){
 const number=v=>typeof v==='number'&&Number.isFinite(v)&&v>=0?Math.round(v*1000)/1000:null;
 const integer=v=>Number.isSafeInteger(v)&&v>=0?v:null;
 const r=raw&&typeof raw==='object'?raw:{};
 const status=['completed','failed','cancelled'].includes(r.status)?r.status:'failed';
 const error=['TIMEOUT','PLAN_NOT_CONNECTED','SOL_NOT_AVAILABLE','MODEL_NOT_AVAILABLE','LOCAL_NATIVE_ERROR','CHILD_ERROR','CHILD_EXIT','IPC_ERROR','CANCELLED'].includes(r.error)?r.error:null;
 const mode=['sol','astra','reverse'].includes(r.mode)?r.mode:'sol';
 const result={schema:1,at:new Date().toISOString(),engine:'native-local',mode,model:mode==='sol'?'gpt-6.2-sol':'gpt-6.3-astra',mediaVersion:r.mediaVersion==='v0.16'?'v0.16':'v0.15',revision:typeof r.revision==='string'&&/^[a-f0-9]{7,40}$/.test(r.revision)?r.revision:null,status,error};
 for(const k of ['authSeconds','modelCheckSeconds','apiCreated','firstText','firstSource','textSeconds','richSeconds','bridgeTotal','firstPreview','browserTotal','mediaTail','compilerSeconds'])result[k]=number(r[k]);
 for(const k of ['webCalls','sourceCount','images','chunks'])result[k]=integer(r[k]);
 result.searchTimes=Array.isArray(r.searchTimes)?r.searchTimes.slice(0,200).map(x=>({at:number(x?.at),duration:number(x?.duration)})):[];
 result.usage={};for(const k of ['input','output','reasoning','cached'])result.usage[k]=integer(r.usage?.[k]);
 result.compilerUsage={};for(const k of ['input','output','reasoning','cached'])result.compilerUsage[k]=integer(r.compilerUsage?.[k]);
 result.mediaReady=typeof r.mediaReady==='boolean'?r.mediaReady:null;
 return result;
}
export function summarize(rows){
 const ok=rows.filter(r=>r.status==='completed');
 const stats=(key,values=ok.map(r=>r[key]))=>{
  const a=values.filter(v=>typeof v==='number'&&Number.isFinite(v)).sort((a,b)=>a-b);
  const p=q=>a.length?a[Math.max(0,Math.ceil(q*a.length)-1)]:null;
  return {n:a.length,p50:p(.5),p90:p(.9),min:a[0]??null,max:a.at(-1)??null};
 };
 const groupBy=keyFn=>{const groups={};for(const r of rows){const key=keyFn(r);if(!groups[key])groups[key]={runs:0,completed:0,failed:0,cancelled:0,total:[]};const g=groups[key];g.runs++;if(['completed','failed','cancelled'].includes(r.status))g[r.status]++;if(r.status==='completed')g.total.push(r.bridgeTotal)}for(const g of Object.values(groups)){g.bridgeTotal=stats('bridgeTotal',g.total);delete g.total}return groups};
 const groups=groupBy(r=>r.revision||'unknown'),byMode=groupBy(r=>['sol','astra','reverse'].includes(r.mode)?r.mode:'sol');
 return {runs:rows.length,completed:ok.length,failed:rows.filter(r=>r.status==='failed').length,cancelled:rows.filter(r=>r.status==='cancelled').length,within25s:ok.filter(r=>typeof r.bridgeTotal==='number'&&r.bridgeTotal<=25).length,metrics:Object.fromEntries(['authSeconds','modelCheckSeconds','apiCreated','firstSource','firstText','firstPreview','textSeconds','mediaTail','richSeconds','bridgeTotal','browserTotal','webCalls','sourceCount','images','compilerSeconds'].map(k=>[k,stats(k)])),byRevision:groups,byMode};
}
export const telemetryDir=join(process.env.LOCALAPPDATA||homedir(),'SHO','NativePilot','Telemetry');
export function revision(root){
 try{const r=spawnSync('git',['rev-parse','--short','HEAD'],{cwd:root,encoding:'utf8',windowsHide:true,timeout:2000});const v=r.stdout?.trim();return r.status===0&&/^[a-f0-9]{7,40}$/.test(v)?v:null}catch{return null}
}
function files(dir){return readdirSync(dir).filter(v=>/^native-\d{4}-\d{2}-\d{2}\.jsonl$/.test(v)).sort()}
export function record(raw,dir=telemetryDir){
 const row=cleanMetrics(raw);
 mkdirSync(dir,{recursive:true});
 const day=row.at.slice(0,10),file=join(dir,'native-'+day+'.jsonl');
 // One line per terminal outcome, with a bounded 30-day local retention window.
 appendFileSync(file,JSON.stringify(row)+'\n',{encoding:'utf8',mode:0o600});
 const cutoff=new Date(Date.now()-29*86400000).toISOString().slice(0,10);
 for(const name of files(dir)){if(name.slice(7,17)<cutoff)unlinkSync(join(dir,name))}
 if(dir===telemetryDir&&existsSync(cloudConfig))setImmediate(()=>{void publishCloud().then(ok=>{if(ok)console.log('NATIVE_TELEMETRY_CLOUD_OK')}).catch(()=>console.warn('NATIVE_TELEMETRY_CLOUD_PENDING'))});
 if(dir===telemetryDir&&existsSync(syncConfig))setImmediate(()=>{try{if(publishLatest())console.log('NATIVE_TELEMETRY_DROPBOX_LOCAL_WRITTEN')}catch{console.warn('NATIVE_TELEMETRY_DROPBOX_LOCAL_WRITE_FAILED')}});
 return row;
}
export function readRows(dir=telemetryDir){
 let names;try{names=files(dir)}catch(e){if(e.code==='ENOENT')return [];throw e}
 const rows=[];
 const cutoff=new Date(Date.now()-29*86400000).toISOString().slice(0,10);
 for(const name of names){if(name.slice(7,17)<cutoff)continue;for(const line of readFileSync(join(dir,name),'utf8').split(/\r?\n/)){if(!line.trim())continue;try{const r=JSON.parse(line);if(r.schema===1&&r.engine==='native-local')rows.push(r)}catch{}}}
 return rows;
}

const syncConfig=join(telemetryDir,'dropbox-sync.json');
export const dropboxRelativePath='Apps/SHO-Native-Telemetry/latest.json';
function roots(){
 const out=new Map();
 for(const base of [process.env.APPDATA,process.env.LOCALAPPDATA].filter(Boolean)){
  try{
   const info=JSON.parse(readFileSync(join(base,'Dropbox','info.json'),'utf8').replace(/^\uFEFF/,''));
   for(const [kind,account] of Object.entries(info)){
    if(typeof account?.path!=='string')continue;
    const root=realpathSync(account.path);
    if(statSync(root).isDirectory())out.set(root,{root,kind});
   }
  }catch{}
 }
 return [...out.values()];
}
function destination(root){
 const selected=roots().find(v=>v.root.toLowerCase()===String(root).toLowerCase());
 if(!selected)throw Error('Configured Dropbox desktop root unavailable');
 const apps=join(selected.root,'Apps');
 if(!statSync(apps).isDirectory()||realpathSync(apps).toLowerCase()!==apps.toLowerCase())throw Error('Existing SHO Dropbox Apps folder required');
 const dir=join(apps,'SHO-Native-Telemetry');
 mkdirSync(dir,{recursive:true});
 if(realpathSync(dir).toLowerCase()!==dir.toLowerCase())throw Error('Telemetry destination is redirected');
 return join(dir,'latest.json');
}
function atomicJSON(file,value){
 const temp=file+'.'+randomBytes(8).toString('hex')+'.tmp';
 try{writeFileSync(temp,JSON.stringify(value,null,2)+'\n',{encoding:'utf8',mode:0o600,flag:'wx'});renameSync(temp,file)}finally{try{unlinkSync(temp)}catch{}}
}
export function shareableReport(rows){
 const clean=rows.filter(r=>r?.schema===1&&r.engine==='native-local'&&typeof r.at==='string'&&/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(r.at)&&Number.isFinite(Date.parse(r.at))).map(r=>({...cleanMetrics(r),at:new Date(r.at).toISOString()}));
 return {schema:1,engine:'native-local',generatedAt:new Date().toISOString(),...summarize(clean),recent:clean.slice(-10)};
}
export function publishLatest(){
 if(!existsSync(syncConfig))return false;
 const config=JSON.parse(readFileSync(syncConfig,'utf8'));
 if(config?.enabled!==true||typeof config.root!=='string')return false;
 const file=destination(config.root);
 atomicJSON(file,shareableReport(readRows()));
 return true;
}
async function configureDropbox(){
 const list=roots();
 if(!list.length)throw Error('Dropbox desktop sync not detected. No data uploaded. Sign in to the correct Dropbox desktop account or use another approved private transport.');
 console.log('Select the Dropbox desktop account connected to SHO Health Files (Outlook). Only numeric telemetry will be synced to /'+dropboxRelativePath);
 list.forEach((v,i)=>console.log((i+1)+': '+v.kind+' - '+v.root));
 const rl=createInterface({input:process.stdin,output:process.stdout});
 try{
  const n=Number((await rl.question('Correct account number (0 cancels): ')).trim());
  if(!Number.isInteger(n)||n<1||n>list.length){console.log('NATIVE_TELEMETRY_SYNC_CANCELLED');return}
  const choice=list[n-1];
  if((await rl.question('Confirm this is the private SHO Outlook Dropbox account and enable sync (YES): ')).trim().toUpperCase()!=='YES'){console.log('NATIVE_TELEMETRY_SYNC_CANCELLED');return}
  destination(choice.root);
  mkdirSync(telemetryDir,{recursive:true});
  atomicJSON(syncConfig,{enabled:true,root:choice.root});
  if(!publishLatest())throw Error('Sync configuration not active');
  console.log('NATIVE_TELEMETRY_DROPBOX_LOCAL_WRITTEN /'+dropboxRelativePath);
  console.log('Cloud visibility must be verified via the connected Dropbox account.');
 }finally{rl.close()}
}


const cloudConfig=join(telemetryDir,'supabase-sync.json');
const cloudEndpoint='https://vhsrupphzcjkdrusonzh.supabase.co/functions/v1/sho-native-telemetry-ingest-v1';
const keyHash=token=>createHash('sha256').update(token,'utf8').digest('hex');
function protectToken(input,encrypt){
 if(process.platform!=='win32')throw Error('Windows DPAPI required');
 const script=encrypt
 ? '$ErrorActionPreference="Stop";$s=ConvertTo-SecureString ([Console]::In.ReadToEnd()) -AsPlainText -Force;[Console]::Write((ConvertFrom-SecureString $s))'
 : '$ErrorActionPreference="Stop";$s=ConvertTo-SecureString ([Console]::In.ReadToEnd());$p=[Runtime.InteropServices.Marshal]::SecureStringToBSTR($s);try{[Console]::Write([Runtime.InteropServices.Marshal]::PtrToStringBSTR($p))}finally{[Runtime.InteropServices.Marshal]::ZeroFreeBSTR($p)}';
 const ps=join(process.env.SystemRoot||'C:\\Windows','System32','WindowsPowerShell','v1.0','powershell.exe');
 const r=spawnSync(ps,['-NoLogo','-NoProfile','-NonInteractive','-Command',script],{input,encoding:'utf8',windowsHide:true,timeout:10000});
 if(r.status!==0||r.error||!r.stdout.trim())throw Error('DPAPI operation failed');
 return r.stdout.trim();
}
function loadCloudToken(){
 if(!existsSync(cloudConfig))return null;
 const config=JSON.parse(readFileSync(cloudConfig,'utf8'));
 if(config?.enabled!==true||typeof config.encryptedKey!=='string')return null;
 const token=protectToken(config.encryptedKey,false);
 if(!/^[a-f0-9]{64}$/.test(token)||keyHash(token)!==config.keyHash)throw Error('Telemetry key invalid');
 return token;
}
function configureCloud(){
 let token=loadCloudToken();
 if(!token){
  token=randomBytes(32).toString('hex');
  const encryptedKey=protectToken(token,true);
  if(protectToken(encryptedKey,false)!==token)throw Error('DPAPI verification failed');
  mkdirSync(telemetryDir,{recursive:true});
  atomicJSON(cloudConfig,{enabled:true,encryptedKey,keyHash:keyHash(token)});
 }
 console.log('NATIVE_TELEMETRY_REGISTRATION_HASH='+keyHash(token));
 console.log('Share only this hash with Lena for one-time server registration. The upload key stays encrypted on this PC.');
}
let cloudQueue=Promise.resolve();
export function publishCloud(){
 const task=cloudQueue.catch(()=>{}).then(async()=>{
  const token=loadCloudToken();if(!token)return false;
  const report=shareableReport(readRows());
  const body=JSON.stringify(report);
  if(Buffer.byteLength(body,'utf8')>65536)throw Error('Report too large; local data retained');
  const response=await fetch(cloudEndpoint,{method:'POST',headers:{'Content-Type':'application/json','x-sho-telemetry-key':token},body,signal:AbortSignal.timeout(12000),redirect:'error'});
  if(!response.ok)throw Error('Telemetry HTTP '+response.status);
  if((await response.json())?.ok!==true)throw Error('Telemetry acknowledgement missing');
  return true;
 });
 cloudQueue=task;return task;
}

if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
 if(process.argv.includes('--report')){const rows=readRows();console.log(JSON.stringify({directory:telemetryDir,...summarize(rows),recent:rows.slice(-10)},null,2))}
 else if(process.argv.includes('--enable-supabase')){try{configureCloud()}catch(e){console.error('NATIVE_TELEMETRY_SETUP_FAILED:',e.message);process.exitCode=1}}
 else if(process.argv.includes('--sync-supabase')){try{console.log(await publishCloud()?'NATIVE_TELEMETRY_CLOUD_OK':'NATIVE_TELEMETRY_CLOUD_NOT_CONFIGURED')}catch(e){console.error('NATIVE_TELEMETRY_CLOUD_PENDING:',e.message);process.exitCode=1}}
 else if(process.argv.includes('--disable-supabase')){if(existsSync(cloudConfig))unlinkSync(cloudConfig);console.log('NATIVE_TELEMETRY_CLOUD_DISABLED_LOCALLY; ask Lena to revoke the server key')}
 else if(process.argv.includes('--enable-dropbox')){try{await configureDropbox()}catch(e){console.error('NATIVE_TELEMETRY_SYNC_FAILED:',e.message);process.exitCode=1}}
 else if(process.argv.includes('--sync-now')){try{console.log(publishLatest()?'NATIVE_TELEMETRY_DROPBOX_LOCAL_WRITTEN':'NATIVE_TELEMETRY_SYNC_NOT_CONFIGURED')}catch(e){console.error('NATIVE_TELEMETRY_SYNC_FAILED:',e.message);process.exitCode=1}}
 else if(process.argv.includes('--disable-dropbox')){if(existsSync(syncConfig))unlinkSync(syncConfig);console.log('NATIVE_TELEMETRY_SYNC_DISABLED; existing cloud report retained')}
 else if(process.argv.includes('--self-test')){
  const row=cleanMetrics({status:'completed',bridgeTotal:22.255,question:'SECRET',answer:'SECRET',usage:{output:123,secret:'SECRET'},searchTimes:[{at:3,duration:1,url:'SECRET'}],error:'SECRET',revision:'5c300cb'});
  if(JSON.stringify(row).includes('SECRET')||row.bridgeTotal!==22.255||row.usage.output!==123)throw Error('Telemetry privacy test failed');
  const s=summarize([row,cleanMetrics({status:'completed',bridgeTotal:50}),cleanMetrics({status:'cancelled',bridgeTotal:4})]);
  if(s.completed!==2||s.within25s!==1||s.metrics.bridgeTotal.p90!==50||s.cancelled!==1)throw Error('Telemetry aggregation test failed');
  const exported=shareableReport([{...row,question:'SECRET',directory:'SECRET',source:'SECRET'}]);
  if(exported.runs!==1||JSON.stringify(exported).includes('SECRET')||exported.recent[0].at!==row.at)throw Error('Telemetry export privacy test failed');
  if(keyHash('abc')!=='ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad')throw Error('Telemetry registration hash test failed');
  const reverse=cleanMetrics({status:'completed',mode:'reverse',compilerSeconds:2.5,bridgeTotal:24,compilerUsage:{input:80,output:40,question:'SECRET'}});
  if(reverse.model!=='gpt-6.3-astra'||reverse.compilerSeconds!==2.5||summarize([reverse]).byMode.reverse.completed!==1||JSON.stringify(reverse).includes('SECRET'))throw Error('Mode telemetry test failed');
  console.log('NATIVE_TELEMETRY_SELF_TEST_OK');
 }else console.log('Use --report, --self-test, --enable-supabase, --sync-supabase, --disable-supabase or Dropbox options');
}
