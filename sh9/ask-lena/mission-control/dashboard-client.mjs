// Read-only planning dashboard. Default static Alpha never connects.
// A reviewed same-origin server must opt in using a response-rendered meta tag.
// No bearer credentials, browser identity assertions, external calls or execution.
import {translate} from './i18n.mjs';
import {formatLap} from './mission-monitor.mjs';
const $=id=>document.getElementById(id);
const t=key=>translate(document.documentElement.lang,key);
const enabled=document.querySelector('meta[name="sho-mc-dashboard"][content="enabled"]')!==null;
let current=null,connection='offline',sequence=0,controller=null;
const ms=x=>Number.isSafeInteger(x)&&x>=0;
function valid(data){
 if(data?.mode!=='planning-only'||data.executionEnabled!==false)return false;
 const m=data.mission;
 if(m===null)return true;
 return !!m&&typeof m.name==='string'&&m.name.length<=160&&typeof m.project==='string'&&m.project.length<=160&&['chatgpt','codex','hybrid'].includes(m.engine)&&['queued','stopped'].includes(m.status)&&typeof m.approved==='boolean'&&ms(m.observedAt)&&ms(m.elapsedMs)&&m.waitingMs===m.elapsedMs&&m.activeMs===0&&m.progressPercent===0&&Array.isArray(m.milestones)&&m.milestones.length>=1&&m.milestones.length<=24&&m.milestones.every(x=>typeof x.name==='string'&&x.name.length<=160&&x.status==='pending')&&Array.isArray(m.events)&&m.events.length<=2&&m.events.every(x=>['approved','stopped'].includes(x.kind)&&ms(x.at)&&x.at<=m.observedAt);
}
function label(id,key){const el=$(id);if(!el)return;el.dataset.i18n=key;el.textContent=t(key)}
function plain(id,value){const el=$(id);if(!el)return;delete el.dataset.i18n;el.textContent=value}
function list(id,rows,emptyKey){
 const el=$(id);if(!el)return;el.replaceChildren();if(!rows.length){const p=document.createElement('p');p.className='empty-note';p.textContent=t(emptyKey);el.append(p);return}
 for(const row of rows){const p=document.createElement('p');p.className='empty-note';p.style.overflowWrap='anywhere';p.textContent=row;el.append(p)}
}
function render(){
 if(!enabled)return;
 const m=current?.mission??null;
 const state=connection==='connected'?'planningConnected':connection==='loading'?'planningLoading':'planningOffline';
 label('mc-connection',state);label('mc-timer-connection',state);
 $('mc-refresh').disabled=connection==='loading';
 label('mc-active-note',state);
 if(!m){
  label('mc-mission-name','missionHeader');label('mc-mission-note',connection==='connected'?'planningEmpty':'noTelemetry');
  for(const id of ['mc-progress','mc-elapsed','mc-active-elapsed','mc-active-time','mc-active-blocked','mc-waiting','mc-development','mc-testing'])plain(id,'—');
  plain('mc-lap','--:--:--.---');list('mc-milestones',[],'noTelemetry');list('mc-events',[],'noTelemetry');list('mc-timeline',[],'noTelemetry');return
 }
 plain('mc-mission-name',m.name);plain('mc-mission-note',m.project+' · '+m.engine.toUpperCase()+' · '+t(m.status==='queued'?'planningQueued':'planningStopped')+' · '+t(m.approved?'planningApproved':'planningNotApproved'));
 plain('mc-progress','0%');plain('mc-elapsed',formatLap(m.elapsedMs));plain('mc-active-elapsed',formatLap(m.elapsedMs));plain('mc-active-time',formatLap(m.activeMs));plain('mc-active-blocked','—');
 plain('mc-lap',formatLap(m.elapsedMs));plain('mc-waiting',formatLap(m.waitingMs));plain('mc-development','—');plain('mc-testing','—');
 list('mc-milestones',m.milestones.map(x=>'○ '+x.name),'planningEmpty');
 const locale=document.documentElement.lang==='en'?'en-GB':'hu-HU';
 const events=m.events.map(e=>new Date(e.at).toLocaleString(locale)+' · '+t(e.kind==='approved'?'planningApproved':'planningStopped'));
 list('mc-events',events,'planningNoEvents');list('mc-timeline',events,'planningNoEvents');
}
async function refresh(){
 if(!enabled)return;
 const n=++sequence;controller?.abort();controller=new AbortController();const local=controller;
 current=null;connection='loading';render();
 try{
  const response=await fetch('/api/mission-control/dashboard',{method:'GET',credentials:'same-origin',cache:'no-store',redirect:'error',headers:{accept:'application/json'},signal:local.signal});
  if(!response.ok||!response.headers.get('content-type')?.includes('application/json'))throw Error('UNAVAILABLE');
  const data=await response.json();if(!valid(data))throw Error('INVALID_DATA');
  if(n!==sequence)return;current=data;connection='connected';
 }catch{if(n!==sequence)return;current=null;connection='offline'}
 render();
}
if(enabled){
 $('mc-refresh').hidden=false;$('mc-refresh').addEventListener('click',refresh);
 $('language').addEventListener('change',render);
 window.addEventListener('pagehide',()=>{sequence++;controller?.abort();current=null;connection='offline';render()});
 window.addEventListener('pageshow',refresh);
 if(document.readyState==='complete')refresh();
}
