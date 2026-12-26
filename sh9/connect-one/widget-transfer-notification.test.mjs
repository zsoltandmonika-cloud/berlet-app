import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createAccount,normalizeRecord} from './account-model.mjs';
import {createWidgetConfig,widgetPresentation} from './widget-model.mjs';
import {exportWidgetSample,importWidgetSample} from './widget-transfer.mjs';
import {notificationPreference,notificationDecision} from './notification-policy.mjs';
const accounts=['gmail','outlook','m365','gmail','gmail'].map((provider,i)=>createAccount({profile:'m',provider,id:'demo-'+i,label:'sample'+i,color:'#AABBCC'}));
const input={id:'fixture',profile:'m',type:'combined',accountKeys:[accounts[0].key,accounts[2].key],opacity:0,font:125,maxRows:12,days:31,showTitles:true,firstDay:'sun',unreadOnly:true,showFrame:false,accountColors:{[accounts[0].key]:'#112233'}};
const canonical='SHOCO1:3,1,0,125,12,31,5,1,0,1,0,#112233,#AABBCC,#AABBCC,#AABBCC,#AABBCC';
test('portable code matches Android canonical fixture and contains no identities',()=>{
 const code=exportWidgetSample('m',accounts,input);assert.equal(code,canonical);
 assert.ok(!code.includes('demo-')&&!code.includes('sample'));
 const cfg=importWidgetSample('m',accounts,'new-id',code);assert.equal(cfg.id,'new-id');assert.equal(exportWidgetSample('m',accounts,cfg),code);
});
test('rejects invalid transfer formats and cross-profile imports',()=>{
 for(const bad of [canonical+',extra',canonical.replace(',125,',',999,'),canonical.replace('#112233','#GGGGGG'),canonical.replace(':3,1,',':3,2,'),canonical.replace(':3,1,',':03,1,')])assert.throws(()=>importWidgetSample('m',accounts,'x',bad),/invalid_widget_transfer/);
 assert.throws(()=>importWidgetSample('m',accounts,'x',canonical.replace(':3,1,',':3,0,')),/widget_profile_mismatch/);
});
test('explicit empty account mask remains empty',()=>{
 const cfg=importWidgetSample('m',accounts,'x',exportWidgetSample('m',accounts,{...input,accountKeys:[]}));assert.deepEqual(cfg.accountKeys,[]);
});
test('widget colors override only selected owned accounts',()=>{
 const cfg=createWidgetConfig('m',accounts,{...input,accountColors:{[accounts[0].key]:'#112233',foreign:'#123456'}});
 assert.equal(cfg.accountColors.foreign,undefined);
 const row=normalizeRecord(accounts[0],'mail',{id:'demo',title:'Fixture',at:'2026-12-26T09:00:00Z',unread:true});
 const result=widgetPresentation({profile:'m',accounts,records:[row],config:cfg,date:'2026-12-26',authorized:true});
 assert.equal(result.mail[0].color,'#112233');assert.equal(accounts[0].color,'#AABBCC');
});
const prefs={enabled:true,sound:'silent',vibration:true,quiet:true,start:'22:00',end:'07:00'};
const decision=(instant,patch={})=>notificationDecision({preference:prefs,instant,authorized:true,permission:true,...patch});
test('notification defaults hide content and disable delivery without consent',()=>{
 assert.equal(notificationPreference().showContent,false);assert.equal(notificationPreference().enabled,false);
 assert.equal(decision('2026-12-26T09:00:00Z',{authorized:false}).deliver,false);
 assert.equal(decision('2026-12-26T09:00:00Z',{permission:false}).deliver,false);
});
test('quiet hours handle midnight, boundary and Budapest winter time',()=>{
 assert.equal(decision('2026-12-26T21:00:00Z').reason,'quiet_hours');assert.equal(decision('2026-12-27T05:59:00Z').deliver,false);
 assert.deepEqual(decision('2026-12-27T06:00:00Z'),{deliver:true,sound:'silent',vibration:true,showContent:false});
});
test('quiet hours follow Budapest summer time and daytime interval',()=>{
 assert.equal(decision('2026-07-26T20:00:00Z').reason,'quiet_hours');
 assert.equal(decision('2026-07-26T10:00:00Z',{preference:{...prefs,start:'12:00',end:'13:00'}}).deliver,false);
 assert.equal(decision('2026-07-26T11:00:00Z',{preference:{...prefs,start:'12:00',end:'13:00'}}).deliver,true);
});
test('equal quiet endpoints mean all day silence; invalid times use defaults',()=>{
 assert.equal(decision('2026-12-26T12:00:00Z',{preference:{...prefs,start:'12:00',end:'12:00'}}).deliver,false);
 assert.equal(notificationPreference({start:'29:00'}).start,'22:00');
});
