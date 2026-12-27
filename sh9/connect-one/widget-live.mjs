// Read-only widget snapshot contract. Never exports provider IDs or credentials.
import {createAccount,normalizeRecord} from './account-model.mjs';
import {widgetPresentation} from './widget-model.mjs';
const types=['mail','month','agenda','combined'];
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const labels={gmail:'Gmail',outlook:'Outlook',m365:'Microsoft 365'};
export function projectWidgetRequest(v){
 if(!v||typeof v!=='object'||Array.isArray(v)||Object.keys(v).some(k=>!['type','connectionIds','maxRows','days','firstDay','unreadOnly','showTitles'].includes(k))||!types.includes(v.type)||
 !Number.isInteger(v.maxRows)||v.maxRows<2||v.maxRows>12||!Number.isInteger(v.days)||v.days<1||v.days>31||!['mon','sun'].includes(v.firstDay)||typeof v.unreadOnly!=='boolean'||typeof v.showTitles!=='boolean'||
 v.connectionIds!==null&&(!Array.isArray(v.connectionIds)||v.connectionIds.length>8||new Set(v.connectionIds).size!==v.connectionIds.length||!v.connectionIds.every(x=>typeof x==='string'&&uuid.test(x))))throw Error('invalid_widget_request');
 return {type:v.type,connectionIds:v.connectionIds===null?null:[...v.connectionIds],maxRows:v.maxRows,days:v.days,firstDay:v.firstDay,unreadOnly:v.unreadOnly,showTitles:v.showTitles};
}
const dateKey=now=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Budapest',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(now));
function plusDays(d,n){return new Date(Date.parse(d+'T00:00:00Z')+n*86400000).toISOString()}
export async function collectLiveWidget({profile,request,connections,read,authorize,now=Date.now,signal}){
 const cfg=projectWidgetRequest(request);
 if(!['m','z'].includes(profile)||!Array.isArray(connections)||typeof read!=='function'||typeof authorize!=='function')throw Error('invalid_widget_request');
 await authorize();
 const owned=connections.filter(c=>c.profile===profile&&['gmail','outlook','m365'].includes(c.provider)&&uuid.test(c.connectionId??''));
 if(cfg.connectionIds?.some(id=>!owned.some(c=>c.connectionId===id)))throw Error('unauthorized_profile');
 const selected=owned.filter(c=>cfg.connectionIds===null||cfg.connectionIds.includes(c.connectionId));
 const active=selected.filter(c=>c.status==='active').slice(0,8);
 const accounts=active.map(c=>createAccount({profile,provider:c.provider,id:c.connectionId,label:c.preferences?.name||labels[c.provider],color:c.preferences?.color||undefined}));
 const date=dateKey(now()),window=cfg.type==='month'?{start:plusDays(date.slice(0,7)+'-01',-8),end:plusDays(date.slice(0,7)+'-01',43)}:{start:plusDays(date,-1),end:plusDays(date,cfg.days+1)};
 const records=[],counts=[];let mailComplete=active.length===selected.length,calendarComplete=mailComplete;
 const mailNeeded=['mail','combined'].includes(cfg.type),calendarNeeded=['month','agenda','combined'].includes(cfg.type);
 for(let i=0;i<active.length;i++){
  const c=active[i],account=accounts[i];
  for(const kind of [...(mailNeeded?['mail','count']:[]),...(calendarNeeded?['calendar']:[])]){
   if(signal?.aborted)throw Error('request_aborted');
   await authorize();
   try{
    const result=await read(c,kind,window,signal);
    if(result.accountKey!==account.key||result.kind!==(kind==='count'?(c.provider==='gmail'?'gmail-label-count':'folder-count'):kind))throw Error('invalid_widget_snapshot');
    if(kind==='count'){
     if(!Number.isSafeInteger(result.data)||result.data<0)throw Error('invalid_widget_snapshot');
     counts.push(result.data);continue;
    }
    if(!Array.isArray(result.rows))throw Error('invalid_widget_snapshot');
    const projected=result.rows.map(r=>{
     if(r.accountKey!==account.key||r.profile!==profile||r.kind!==kind)throw Error('invalid_widget_snapshot');
     return normalizeRecord(account,kind,r);
    });
    records.push(...projected);
    if(kind==='mail'&&result.complete!==true)mailComplete=false;
    if(kind==='calendar'&&result.complete!==true)calendarComplete=false;
   }catch(e){
    if(signal?.aborted||['unauthorized_profile','session_changed','request_aborted'].includes(e?.message))throw e;
    if(kind==='mail')mailComplete=false;
    if(kind==='calendar')calendarComplete=false;
   }
  }
 }
 await authorize();if(signal?.aborted)throw Error('request_aborted');
 const view=widgetPresentation({profile,accounts,records,date,authorized:true,config:{...cfg,id:'live-widget',profile,accountKeys:null}});
 const clean=(r,kind)=>({label:r.label,color:r.color,...(cfg.showTitles?{title:r.title}:{}),...(kind==='mail'?{at:r.at,unread:r.unread}:{start:r.start,end:r.end})});
 return {version:1,profile,type:cfg.type,observedAt:now(),date,mailComplete:!mailNeeded||mailComplete,calendarComplete:!calendarNeeded||calendarComplete,
 unread:mailNeeded&&counts.length===selected.length?counts.reduce((a,b)=>a+b,0):null,
 mail:view.mail.map(r=>clean(r,'mail')),agenda:view.agenda.map(r=>clean(r,'calendar')),days:view.days};
}
