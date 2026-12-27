import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createAccount,normalizeRecord} from './account-model.mjs';
import {createWidgetConfig,normalizeWidgetConfigs,widgetPresentation} from './widget-model.mjs';
const a=createAccount({profile:'m',provider:'gmail',id:'a',label:'Fixture A',color:'#FF8800'});
const b=createAccount({profile:'m',provider:'outlook',id:'b',label:'Fixture B',color:'#0088FF'});
const z=createAccount({profile:'z',provider:'gmail',id:'a',label:'Other'});
const accounts=[a,b,z];
const config=(patch={})=>({id:'widget1',profile:'m',type:'combined',...patch});
const records=[
 normalizeRecord(a,'mail',{id:'a1',title:'Private sample',at:'2026-12-26T10:00:00Z',unread:true}),
 normalizeRecord(b,'mail',{id:'b1',title:'Other sample',at:'2026-12-26T09:00:00Z',unread:false}),
 normalizeRecord(z,'mail',{id:'z1',title:'Foreign profile',at:'2026-12-26T11:00:00Z',unread:true}),
 normalizeRecord(a,'calendar',{id:'a2',title:'Private appointment',start:'2026-12-26T10:00:00Z',end:'2026-12-26T11:00:00Z'}),
 normalizeRecord(b,'calendar',{id:'b2',title:'Later appointment',start:'2027-01-03T10:00:00Z',end:'2027-01-03T11:00:00Z'})
];
const render=(patch={},authorized=true)=>widgetPresentation({profile:'m',accounts,records,config:config(patch),date:'2026-12-26',authorized});
test('Multiple independent widget configurations with bounded appearance settings',()=>{
 const rows=normalizeWidgetConfigs('m',accounts,[config({id:'a',opacity:0,font:130}),config({id:'b',opacity:100,font:85}),config({id:'bad',profile:'z'})]);
 assert.equal(rows.length,2);assert.equal(rows[0].opacity,0);assert.equal(rows[1].opacity,100);assert.equal(rows[0].font,130);assert.equal(rows[1].font,85);
 assert.equal(createWidgetConfig('m',accounts,config({opacity:-1})).opacity,75);
});
test('Reject cross-profile widget; explicit empty selection never falls back to all',()=>{
 assert.throws(()=>createWidgetConfig('m',accounts,config({profile:'z'})),/invalid_widget/);
 const r=render({accountKeys:[z.key]});assert.equal(r.mail.length,0);assert.equal(r.agenda.length,0);
});
test('Lock hides all record data and counts',()=>{
 const r=render({showTitles:true},false);assert.equal(r.locked,true);assert.equal(r.unread,0);assert.deepEqual(r.mail,[]);assert.deepEqual(r.agenda,[]);assert.deepEqual(r.days,[]);
});
test('Default hides titles; opt-in permits owned content only',()=>{
 const r=render();assert.equal(r.mail.length,2);assert.equal(r.agenda.length,1);assert.ok(r.mail.every(x=>!Object.hasOwn(x,'title')));assert.ok(r.agenda.every(x=>!Object.hasOwn(x,'title')));
 const visible=render({showTitles:true});assert.equal(visible.mail[0].title,'Private sample');assert.ok(visible.mail.every(x=>x.accountKey!==z.key));
});
test('Mail unread-only selection and independent account colors',()=>{
 const r=render({type:'mail',accountKeys:[a.key],unreadOnly:true});assert.equal(r.unread,1);assert.equal(r.mail.length,1);assert.equal(r.mail[0].color,'#FF8800');assert.deepEqual(r.agenda,[]);
});
test('Calendar month has 42 cells and configurable week start',()=>{
 const mon=render({type:'month'}),sun=render({type:'month',firstDay:'sun'});
 assert.equal(mon.days.length,42);assert.equal(mon.days[0].date,'2026-11-30');assert.equal(sun.days[0].date,'2026-11-29');assert.equal(mon.days.find(x=>x.date==='2026-12-26').count,1);assert.equal(mon.mail.length,0);
});
test('Agenda date range and calendar visibility honored',()=>{
 assert.equal(render({type:'agenda',days:1}).agenda.length,1);assert.equal(render({type:'agenda',days:10}).agenda.length,2);
 const hidden={...b,calendarVisible:false};const r=widgetPresentation({profile:'m',accounts:[a,hidden,z],records,config:config({type:'agenda',days:10}),date:'2026-12-26',authorized:true});assert.equal(r.agenda.length,1);
});
test('Invalid date rejected and widget settings never include content',()=>{
 assert.throws(()=>widgetPresentation({profile:'m',accounts,records,config:config(),date:'2026-02-31',authorized:true}),/invalid_widget_date/);
 const c=createWidgetConfig('m',accounts,config({title:'secret',accessToken:'secret'}));assert.equal(JSON.stringify(c).includes('secret'),false);
});


import {collectLiveWidget,projectWidgetRequest} from './widget-live.mjs';
import {accountKey} from './account-model.mjs';
test('Live widget reads only owned accounts and projects real counts separately from partial rows',async()=>{
 const id='11111111-1111-4111-8111-111111111111',other='22222222-2222-4222-8222-222222222222';
 const c={profile:'m',provider:'gmail',connectionId:id,status:'active',preferences:{name:'Munka',color:'#aabbcc'}},foreign={...c,profile:'z',connectionId:other};
 const req={type:'combined',connectionIds:null,maxRows:5,days:7,firstDay:'mon',unreadOnly:false,showTitles:false};
 const calls=[];const key=accountKey('m','gmail',id);
 const options={profile:'m',request:req,connections:[c,foreign],authorize:async()=>{},now:()=>Date.parse('2026-12-27T09:00:00Z'),read:async(account,kind)=>{
  calls.push([account.connectionId,kind]);assert.equal(account.connectionId,id);
  if(kind==='count')return {accountKey:key,kind:'gmail-label-count',data:42};
  return {accountKey:key,kind,complete:kind==='calendar',rows:[{profile:'m',accountKey:key,kind,id:'private-provider-id',title:'secret title',...(kind==='mail'?{at:'2026-12-27T08:00:00Z',unread:true}:{start:'2026-12-27T10:00:00Z',end:'2026-12-27T11:00:00Z'})}]};
 }};
 const r=await collectLiveWidget(options);assert.equal(r.unread,42);assert.equal(r.mailComplete,false);assert.equal(r.calendarComplete,true);assert.equal(r.mail.length,1);assert.equal(r.agenda.length,1);
 assert.equal(JSON.stringify(r).includes('secret title'),false);assert.equal(JSON.stringify(r).includes('private-provider-id'),false);assert.equal(JSON.stringify(r).includes(id),false);
 assert.equal(r.mail[0].label,'Munka');
 await assert.rejects(collectLiveWidget({...options,request:{...req,connectionIds:[other]}}),/unauthorized_profile/);
 assert.equal((await collectLiveWidget({...options,request:{...req,connectionIds:[]}})).unread,0);
 assert.throws(()=>projectWidgetRequest({...req,token:'secret'}),/invalid_widget_request/);
 const unavailable=await collectLiveWidget({...options,read:async()=>{throw Error('provider_rate_limited')}});assert.equal(unavailable.unread,null);assert.equal(unavailable.mailComplete,false);
});
