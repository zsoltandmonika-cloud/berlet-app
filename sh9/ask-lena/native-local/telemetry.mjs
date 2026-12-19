// Private, local-only numeric performance telemetry. No prompt, response, URL, credential or profile logging.
import {mkdirSync,appendFileSync,readdirSync,readFileSync,unlinkSync,statSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {homedir} from 'node:os';
import {spawnSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
export function cleanMetrics(raw){
 const number=v=>typeof v==='number'&&Number.isFinite(v)&&v>=0?Math.round(v*1000)/1000:null;
 const integer=v=>Number.isSafeInteger(v)&&v>=0?v:null;
 const r=raw&&typeof raw==='object'?raw:{};
 const status=['completed','failed','cancelled'].includes(r.status)?r.status:'failed';
 const error=['TIMEOUT','PLAN_NOT_CONNECTED','SOL_NOT_AVAILABLE','LOCAL_NATIVE_ERROR','CHILD_ERROR','CHILD_EXIT','IPC_ERROR','CANCELLED'].includes(r.error)?r.error:null;
 const result={schema:1,at:new Date().toISOString(),engine:'native-local',model:'gpt-6.2-sol',mediaVersion:'v0.15',revision:typeof r.revision==='string'&&/^[a-f0-9]{7,40}$/.test(r.revision)?r.revision:null,status,error};
 for(const k of ['authSeconds','modelCheckSeconds','apiCreated','firstText','firstSource','textSeconds','richSeconds','bridgeTotal','firstPreview','browserTotal','mediaTail'])result[k]=number(r[k]);
 for(const k of ['webCalls','sourceCount','images','chunks'])result[k]=integer(r[k]);
 result.searchTimes=Array.isArray(r.searchTimes)?r.searchTimes.slice(0,200).map(x=>({at:number(x?.at),duration:number(x?.duration)})):[];
 result.usage={};for(const k of ['input','output','reasoning','cached'])result.usage[k]=integer(r.usage?.[k]);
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
 const groups={};
 for(const r of rows){const key=r.revision||'unknown';if(!groups[key])groups[key]={runs:0,completed:0,failed:0,cancelled:0,total:[]};const g=groups[key];g.runs++;if(['completed','failed','cancelled'].includes(r.status))g[r.status]++;if(r.status==='completed')g.total.push(r.bridgeTotal)}
 for(const g of Object.values(groups)){g.bridgeTotal=stats('bridgeTotal',g.total);delete g.total}
 return {runs:rows.length,completed:ok.length,failed:rows.filter(r=>r.status==='failed').length,cancelled:rows.filter(r=>r.status==='cancelled').length,within25s:ok.filter(r=>typeof r.bridgeTotal==='number'&&r.bridgeTotal<=25).length,metrics:Object.fromEntries(['authSeconds','modelCheckSeconds','apiCreated','firstSource','firstText','firstPreview','textSeconds','mediaTail','richSeconds','bridgeTotal','browserTotal','webCalls','sourceCount','images'].map(k=>[k,stats(k)])),byRevision:groups};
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
 return row;
}
export function readRows(dir=telemetryDir){
 let names;try{names=files(dir)}catch(e){if(e.code==='ENOENT')return [];throw e}
 const rows=[];
 const cutoff=new Date(Date.now()-29*86400000).toISOString().slice(0,10);
 for(const name of names){if(name.slice(7,17)<cutoff)continue;for(const line of readFileSync(join(dir,name),'utf8').split(/\r?\n/)){if(!line.trim())continue;try{const r=JSON.parse(line);if(r.schema===1&&r.engine==='native-local')rows.push(r)}catch{}}}
 return rows;
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
 if(process.argv.includes('--report')){const rows=readRows();console.log(JSON.stringify({directory:telemetryDir,...summarize(rows),recent:rows.slice(-10)},null,2))}
 else if(process.argv.includes('--self-test')){
  const row=cleanMetrics({status:'completed',bridgeTotal:22.255,question:'SECRET',answer:'SECRET',usage:{output:123,secret:'SECRET'},searchTimes:[{at:3,duration:1,url:'SECRET'}],error:'SECRET',revision:'5c300cb'});
  if(JSON.stringify(row).includes('SECRET')||row.bridgeTotal!==22.255||row.usage.output!==123)throw Error('Telemetry privacy test failed');
  const s=summarize([row,cleanMetrics({status:'completed',bridgeTotal:50}),cleanMetrics({status:'cancelled',bridgeTotal:4})]);
  if(s.completed!==2||s.within25s!==1||s.metrics.bridgeTotal.p90!==50||s.cancelled!==1)throw Error('Telemetry aggregation test failed');
  console.log('NATIVE_TELEMETRY_SELF_TEST_OK');
 }else console.log('Use --report or --self-test');
}
