// Read-only widget snapshot contract. V1 unchanged; V2 adds scoped item references, never credentials.
import {createAccount,normalizeRecord} from './account-model.mjs';
import {widgetPresentation} from './widget-model.mjs';
import {hungarianHolidayDay,familyCelebrationsForDay} from './calendar-holiday.mjs';
const types=['mail','month','agenda','combined'];
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const labels={gmail:'Gmail',outlook:'Outlook',m365:'Microsoft 365'};
export function projectWidgetRequest(v){
 if(!v||typeof v!=='object'||Array.isArray(v)||Object.keys(v).some(k=>!['type','connectionIds','maxRows','days','firstDay','unreadOnly','showTitles','version','monthDate','selectedDate','showDetails','showPreview','showBrands','showCalendarDecorations'].includes(k))||!types.includes(v.type)||
 !Number.isInteger(v.maxRows)||v.maxRows<2||v.maxRows>12||!Number.isInteger(v.days)||v.days<1||v.days>31||!['mon','sun'].includes(v.firstDay)||typeof v.unreadOnly!=='boolean'||typeof v.showTitles!=='boolean'||
 v.connectionIds!==null&&(!Array.isArray(v.connectionIds)||v.connectionIds.length>8||new Set(v.connectionIds).size!==v.connectionIds.length||!v.connectionIds.every(x=>typeof x==='string'&&uuid.test(x))))throw Error('invalid_widget_request');
 const extra=['monthDate','selectedDate','showDetails','showPreview','showBrands','showCalendarDecorations'];
 if(v.version!==undefined&&v.version!==2||v.version!==2&&extra.some(k=>Object.hasOwn(v,k)))throw Error('invalid_widget_request');
 if(v.showBrands!==undefined&&(typeof v.showBrands!=='boolean'||v.showBrands&&(!v.showDetails||!['mail','combined'].includes(v.type))))throw Error('invalid_widget_request');
 if(v.showCalendarDecorations!==undefined&&(typeof v.showCalendarDecorations!=='boolean'||v.showCalendarDecorations&&!['month','agenda','combined'].includes(v.type)))throw Error('invalid_widget_request');
 const dateOk=d=>typeof d==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(d)&&Number.isFinite(Date.parse(d+'T00:00:00Z'))&&new Date(d+'T00:00:00Z').toISOString().slice(0,10)===d;
 if(v.version===2&&(typeof v.showDetails!=='boolean'||typeof v.showPreview!=='boolean'||v.showPreview&&!v.showDetails||v.type!=='month'&&(v.monthDate!==undefined||v.selectedDate!==undefined)||v.monthDate!==undefined&&(!dateOk(v.monthDate)||!v.monthDate.endsWith('-01'))||v.selectedDate!==undefined&&!dateOk(v.selectedDate)))throw Error('invalid_widget_request');
 return {type:v.type,connectionIds:v.connectionIds===null?null:[...v.connectionIds],maxRows:v.maxRows,days:v.days,firstDay:v.firstDay,unreadOnly:v.unreadOnly,showTitles:v.showTitles,...(v.version===2?{version:2,showDetails:v.showDetails,showPreview:v.showPreview,...(v.showBrands===undefined?{}:{showBrands:v.showBrands}),...(v.showCalendarDecorations===undefined?{}:{showCalendarDecorations:v.showCalendarDecorations}),...(v.monthDate===undefined?{}:{monthDate:v.monthDate}),...(v.selectedDate===undefined?{}:{selectedDate:v.selectedDate})}:{})};
}
const dateKey=now=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Budapest',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(now));
function plusDays(d,n){return new Date(Date.parse(d+'T00:00:00Z')+n*86400000).toISOString()}
export async function collectLiveWidget({profile,request,connections,read,authorize,now=Date.now,signal,familyDates=[],familyDatesComplete=true}){
 const cfg=projectWidgetRequest(request);
 if(!['m','z'].includes(profile)||!Array.isArray(connections)||typeof read!=='function'||typeof authorize!=='function')throw Error('invalid_widget_request');
 await authorize();
 const owned=connections.filter(c=>c.profile===profile&&['gmail','outlook','m365'].includes(c.provider)&&uuid.test(c.connectionId??''));
 if(cfg.connectionIds?.some(id=>!owned.some(c=>c.connectionId===id)))throw Error('unauthorized_profile');
 const selected=owned.filter(c=>cfg.connectionIds===null||cfg.connectionIds.includes(c.connectionId));
 const active=selected.filter(c=>c.status==='active').slice(0,8);
 const accounts=active.map(c=>createAccount({profile,provider:c.provider,id:c.connectionId,label:c.preferences?.name||labels[c.provider],color:c.preferences?.color||undefined}));
 const today=dateKey(now()),v2=cfg.version===2,date=cfg.monthDate??today;
 if(cfg.monthDate&&Math.abs(Date.parse(date)-Date.parse(today))>370*86400000)throw Error('invalid_widget_request');
 const first=date.slice(0,7)+'-01';
 const selectedDate=cfg.selectedDate??(today.slice(0,7)===first.slice(0,7)?today:first);
 if(v2&&cfg.type==='month'&&(selectedDate<first||selectedDate.slice(0,7)!==first.slice(0,7)))throw Error('invalid_widget_request');
 const window=cfg.type==='month'?{start:plusDays(first,-8),end:plusDays(first,43)}:{start:plusDays(today,-1),end:plusDays(today,cfg.days+1)};
 const records=[],counts=[],accountCounts=new Map();let mailComplete=active.length===selected.length,calendarComplete=mailComplete;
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
     counts.push(result.data);accountCounts.set(account.id,result.data);continue;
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
 const byRecord=new Map(records.map(r=>[JSON.stringify([r.accountKey,r.kind,r.id]),r]));
 const byAccount=new Map(accounts.map(a=>[a.key,a]));
 const clean=(r,kind)=>{
  const raw=byRecord.get(JSON.stringify([r.accountKey,kind,r.id])),account=byAccount.get(r.accountKey);
  const optional={};
  if(v2&&cfg.showTitles&&cfg.showDetails&&raw){
   for(const key of kind==='mail'?['sender','starred','important',...(cfg.showPreview?['preview']:[])]:['location'])if(raw[key]!==undefined)optional[key]=raw[key];
  }
  if(v2&&cfg.showTitles&&cfg.showDetails&&cfg.showBrands===true&&kind==='mail'&&raw?.senderDomain){
   optional.senderDomain=raw.senderDomain;
   if(raw.senderBrandHint)optional.senderBrandHint=raw.senderBrandHint;
  }
  return {label:r.label,color:r.color,...(cfg.showTitles?{title:r.title}:{}),...(kind==='mail'?{at:r.at,unread:r.unread}:{start:r.start,end:r.end}),...(v2?{connectionId:account.id,provider:account.provider,itemId:r.id,...optional}:{})};
 };
 const dayAgenda=v2&&cfg.type==='month'?records.filter(r=>r.kind==='calendar'&&dateKey(Date.parse(r.start))===selectedDate).sort((a,b)=>a.start.localeCompare(b.start)).slice(0,cfg.maxRows).map(r=>({...r,label:byAccount.get(r.accountKey).label,color:byAccount.get(r.accountKey).color})):view.agenda;
 // Keep all eligible account choices available after switching to a single account.
 const accountList=v2?owned.filter(c=>c.status==='active').sort((a,b)=>Number(cfg.connectionIds?.includes(b.connectionId)??false)-Number(cfg.connectionIds?.includes(a.connectionId)??false)).slice(0,8).map(c=>{
  const a=createAccount({profile,provider:c.provider,id:c.connectionId,label:c.preferences?.name||labels[c.provider],color:c.preferences?.color||undefined});
  return {connectionId:a.id,provider:a.provider,label:a.label,color:a.color,unread:accountCounts.get(a.id)??null};
 }):null;
 const decorationDates=cfg.type==='month'?view.days.map(d=>d.date):Array.from({length:cfg.days},(_,i)=>plusDays(today,i).slice(0,10));
 let calendarDecorations=null;
 if(v2&&cfg.showCalendarDecorations===true){
  const publicDays=decorationDates.flatMap(date=>{const day=hungarianHolidayDay(date);return day?[{date,kind:day.kind,hu:day.hu,en:day.en}]:[]});
  const family=cfg.showTitles?decorationDates.flatMap(date=>familyCelebrationsForDay(date,familyDates).map(x=>({date,...x}))):[];
  // Keep the native payload bounded and explicitly signal incomplete private data.
  if(cfg.showTitles&&(!familyDatesComplete||family.length>100))calendarComplete=false;
  calendarDecorations=[...publicDays,...family.slice(0,100)].sort((a,b)=>a.date.localeCompare(b.date));
 }
 return {version:v2?2:1,profile,type:cfg.type,observedAt:now(),date,mailComplete:!mailNeeded||mailComplete,calendarComplete:!calendarNeeded||calendarComplete,
 unread:mailNeeded&&counts.length===selected.length?counts.reduce((a,b)=>a+b,0):null,
 mail:view.mail.map(r=>clean(r,'mail')),agenda:dayAgenda.map(r=>clean(r,'calendar')),days:view.days,...(calendarDecorations===null?{}:{calendarDecorations}),...(v2?{accounts:accountList,...(cfg.type==='month'?{selectedDate}:{})}:{})};
}
