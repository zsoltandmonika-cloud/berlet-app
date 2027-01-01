import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createReadAdapter} from './provider-read.mjs';
const window={start:'2026-12-26T00:00:00Z',end:'2026-12-27T00:00:00Z'};
test('Gmail inbox requests only subject and metadata; unread and next token',async()=>{
 const calls=[];const a=createReadAdapter({provider:'gmail',getJson:async(url,o)=>{calls.push([url,o]);return calls.length===1?{messages:[{id:'abc'}],nextPageToken:'x+y'}:{id:'abc',internalDate:'1760000000000',labelIds:['UNREAD'],payload:{headers:[{name:'Subject',value:'test'}]},body:'not returned'}}});
 const r=await a.inbox();assert.equal(r.rows[0].title,'test');assert.equal(r.rows[0].unread,true);assert.equal(r.next,'x+y');assert.ok(calls.every(x=>x[1].method==='GET'));assert.ok(calls[1][0].includes('format=metadata'));assert.equal('body' in r.rows[0],false);
});
test('Graph mailbox metadata with immutable IDs',async()=>{
 let h;const a=createReadAdapter({provider:'m365',getJson:async(u,o)=>{h=o.headers;return {value:[{id:'a',subject:'test',receivedDateTime:'2026-12-26T09:00:00Z',isRead:true}]}}});
 const r=await a.inbox();assert.equal(r.rows[0].unread,false);assert.ok(h.Prefer.includes('ImmutableId'));
});
test('Reject foreign nextLink before transport',async()=>{
 let called=0;const a=createReadAdapter({provider:'outlook',getJson:async()=>{called++;return {value:[]}}});
 await assert.rejects(a.inbox({cursor:'https://evil.example/?x=1'}),/unsafe_graph_nextlink/);assert.equal(called,0);
});
test('Graph calendar UTC, private masking and explicit all-day warning',async()=>{
 const a=createReadAdapter({provider:'outlook',getJson:async()=>({value:[{id:'a',subject:'secret',sensitivity:'private',start:{dateTime:'2026-12-26T09:00:00',timeZone:'UTC'},end:{dateTime:'2026-12-26T10:00:00',timeZone:'UTC'}},{id:'b',isAllDay:true}]})});
 const r=await a.calendar(window);assert.equal(r.rows.length,1);assert.equal(r.rows[0].title,'Privát esemény');assert.equal(r.warnings[0].code,'all_day_not_supported');
});
test('Google timed event and pagination',async()=>{
 const a=createReadAdapter({provider:'gmail',getJson:async()=>({items:[{id:'a',summary:'test',start:{dateTime:'2026-12-26T10:00:00+01:00'},end:{dateTime:'2026-12-26T11:00:00+01:00'}}],nextPageToken:'next'})});
 const r=await a.calendar(window);assert.equal(r.rows[0].start,'2026-12-26T09:00:00.000Z');assert.equal(r.next,'next');
});
test('Reject mismatched Gmail message identity',async()=>{
 let n=0;const a=createReadAdapter({provider:'gmail',getJson:async()=>++n===1?{messages:[{id:'a'}]}:{id:'b'}});
 await assert.rejects(a.inbox(),/message_id_mismatch/);
});
test('Reject calendar cursor from mail collection',async()=>{
 const a=createReadAdapter({provider:'outlook',getJson:async()=>{throw Error('must_not_call')}});
 await assert.rejects(a.calendar({...window,cursor:'https://graph.microsoft.com/v1.0/me/mailFolders/inbox/messages?$skip=10'}),/unsafe_graph_nextlink/);
});
test('Reject invalid window and unknown providers',async()=>{
 assert.throws(()=>createReadAdapter({provider:'unknown',getJson:()=>{}}),/invalid_adapter/);
 const a=createReadAdapter({provider:'gmail',getJson:async()=>{throw Error('must_not_call')}});
 await assert.rejects(a.calendar({start:window.end,end:window.start}),/invalid_calendar_window/);
});

import {gmailListFilter,readGmailLabels,readGmailLabelCount} from './gmail-folders.mjs';
test('Gmail folder list uses exact label, permits spam/trash and fixed archive search only',async()=>{
 for(const label of ['SENT','DRAFT','STARRED','SPAM','TRASH','Label_42','ARCHIVE']){
  let url;const a=createReadAdapter({provider:'gmail',gmailLabel:label,getJson:async(u)=>{url=new URL(u);return {messages:[]}}});
  await a.inbox();if(label==='ARCHIVE'){assert.equal(url.searchParams.get('q'),'-in:inbox -in:drafts -in:spam -in:trash');assert.equal(url.searchParams.has('labelIds'),false)}
  else assert.equal(url.searchParams.get('labelIds'),label);
  assert.equal(url.searchParams.get('includeSpamTrash'),['SPAM','TRASH'].includes(label)?'true':null);
 }
 for(const v of ['../x','https://evil.invalid','Label_1&q=from:x','CUSTOM'])assert.throws(()=>gmailListFilter(v),/invalid_mail_folder/);
});
test('Gmail labels project user labels and real unread count; archive count stays unknown',async()=>{
 const rows=await readGmailLabels(async()=>({labels:[{id:'Label_42',name:'Munka',type:'user',secret:'leak'},{id:'IMPORTANT',name:'IMPORTANT',type:'system'}]}));
 assert.equal(rows.find(x=>x.id==='Label_42').name,'Munka');assert.equal(rows.find(x=>x.id==='IMPORTANT'),undefined);assert.equal(JSON.stringify(rows).includes('leak'),false);
 assert.equal(await readGmailLabelCount(async u=>{assert.match(u,/\/labels\/Label_42\?/);return {id:'Label_42',messagesUnread:19}},'Label_42'),19);
 assert.equal(await readGmailLabelCount(async()=>{throw Error('must_not_call')},'ARCHIVE'),null);
 await assert.rejects(readGmailLabelCount(async()=>({id:'Label_43',messagesUnread:0}),'Label_42'),/invalid_provider_response/);
});

test('Google reminders: inherited, custom, disabled and unknown remain distinct',async()=>{
 const base={summary:'Example',start:{dateTime:'2026-12-26T10:00:00+01:00'},end:{dateTime:'2026-12-26T11:00:00+01:00'}};
 let fields;
 const a=createReadAdapter({provider:'gmail',includeCalendarReminders:true,getJson:async u=>{
  fields=new URL(u).searchParams.get('fields');
  return {defaultReminders:[{method:'popup',minutes:60}],items:[
   {...base,id:'a',reminders:{useDefault:true}},
   {...base,id:'b',reminders:{useDefault:false,overrides:[{method:'email',minutes:120},{method:'popup',minutes:10}]}},
   {...base,id:'c',reminders:{useDefault:false}},
   {...base,id:'d',reminders:{useDefault:true},visibility:'private'},
   {...base,id:'e'}]};
 }});
 const {rows}=await a.calendar(window);
 assert.match(fields,/defaultReminders/);
 assert.deepEqual(rows[0].reminders,{source:'default',items:[{method:'popup',minutes:60}]});
 assert.equal(rows[1].reminders.items.length,2);
 assert.deepEqual(rows[2].reminders.items,[]);
 assert.equal(rows[3].reminders,undefined);assert.equal(rows[4].reminders,undefined);
});
test('Graph reminder on, off, malformed and opt-in boundary',async()=>{
 const base={subject:'Example',start:{dateTime:'2026-12-26T09:00:00',timeZone:'UTC'},end:{dateTime:'2026-12-26T10:00:00',timeZone:'UTC'}};
 let fields;
 const getJson=async u=>{fields=new URL(u).searchParams.get('$select');return {value:[
  {...base,id:'a',isReminderOn:true,reminderMinutesBeforeStart:60},
  {...base,id:'b',isReminderOn:false,reminderMinutesBeforeStart:15},
  {...base,id:'c',isReminderOn:true,reminderMinutesBeforeStart:-1}]};};
 const a=createReadAdapter({provider:'outlook',includeCalendarReminders:true,getJson});
 const {rows}=await a.calendar(window);assert.match(fields,/isReminderOn/);
 assert.deepEqual(rows[0].reminders.items,[{method:'notification',minutes:60}]);assert.deepEqual(rows[1].reminders.items,[]);assert.equal(rows[2].reminders,undefined);
 const b=await createReadAdapter({provider:'outlook',getJson}).calendar(window);
 assert.doesNotMatch(fields,/isReminderOn/);assert.equal(b.rows[0].reminders,undefined);
});

test('browser all-day dates remain floating across Budapest DST and are end-exclusive',async()=>{
 const google=createReadAdapter({provider:'gmail',includeAllDay:true,getJson:async()=>({items:[{id:'a',summary:'Fixture',start:{date:'2027-03-27'},end:{date:'2027-03-30'}}]})});
 const g=await google.calendar(window);assert.equal(g.rows[0].allDay,true);assert.equal(g.rows[0].startDate,'2027-03-27');assert.equal(g.rows[0].endDate,'2027-03-30');
 const graph=createReadAdapter({provider:'outlook',includeAllDay:true,getJson:async()=>({value:[{id:'a',isAllDay:true,subject:'Fixture',originalStartTimeZone:'Central Europe Standard Time',originalEndTimeZone:'Central Europe Standard Time',start:{dateTime:'2027-03-26T23:00:00',timeZone:'UTC'},end:{dateTime:'2027-03-29T22:00:00',timeZone:'UTC'}}]})});
 const r=await graph.calendar(window);assert.equal(r.rows[0].startDate,'2027-03-27');assert.equal(r.rows[0].endDate,'2027-03-30');assert.equal(r.rows[0].allDay,true);
 const unsupported=createReadAdapter({provider:'m365',includeAllDay:true,getJson:async()=>({value:[{id:'b',isAllDay:true,originalStartTimeZone:'Unknown zone',originalEndTimeZone:'Unknown zone'}]})});
 const u=await unsupported.calendar(window);assert.equal(u.rows.length,0);assert.equal(u.warnings[0].code,'all_day_timezone_unavailable');
});

import {graphFolderPageUrl,createFolderReader} from './mail-folders.mjs';
test('Browser inbox metadata is opt-in and does not expand default folder reads',async()=>{
 const raw={id:'a',subject:'Fixture',receivedDateTime:'2026-12-26T09:00:00Z',isRead:false,from:{emailAddress:{name:'Alice',address:'alice@example.invalid'}},bodyPreview:'Preview',flag:{flagStatus:'flagged'},hasAttachments:true,importance:'high',accessToken:'leak'};
 const transport={readFolderPage:async(folder,opts)=>{assert.equal(folder,'inbox');return {data:{value:[raw]},next:null}}};
 const plain=(await createFolderReader({folder:'inbox',transport}).inbox()).rows[0];assert.equal('sender' in plain,false);assert.equal('preview' in plain,false);
 const row=(await createFolderReader({folder:'inbox',transport,mailListMetadata:true}).inbox()).rows[0];assert.equal(row.sender,'Alice');assert.equal(row.preview,'Preview');assert.equal(row.starred,true);assert.equal(row.hasAttachments,true);assert.equal('accessToken' in row,false);
 assert.equal(new URL(graphFolderPageUrl('inbox')).searchParams.get('$select').includes('from'),false);
 assert.equal(new URL(graphFolderPageUrl('inbox',50,true)).searchParams.get('$select').includes('bodyPreview'),true);
});
test('Gmail authenticated inbox can include real From, snippet and starred labels',async()=>{
 let count=0;const a=createReadAdapter({provider:'gmail',widgetMetadata:true,widgetPreview:true,mailListMetadata:true,getJson:async(url)=>{if(++count===1)return {messages:[{id:'abc'}]};const u=new URL(url);assert.ok(u.searchParams.getAll('metadataHeaders').includes('From'));assert.ok(u.searchParams.get('fields').includes('snippet'));return {id:'abc',internalDate:'1760000000000',labelIds:['STARRED'],snippet:'Preview',payload:{headers:[{name:'Subject',value:'Fixture'},{name:'From',value:'Alice <alice@example.invalid>'}]}}}});
 const row=(await a.inbox()).rows[0];assert.equal(row.sender,'Alice <alice@example.invalid>');assert.equal(row.preview,'Preview');assert.equal(row.starred,true);assert.equal('hasAttachments' in row,false);
});

test('Graph sender domain uses existing structured From only and browser mail-list scope',async()=>{
 const raw={id:'a',subject:'Fixture',receivedDateTime:'2026-12-26T09:00:00Z',isRead:false,from:{emailAddress:{name:'Allegro',address:'notice@ERTESITESEK.ALLEGRO.HU'}}};
 for(const provider of ['outlook','m365']){
  let calls=0;
  const getJson=async url=>{calls++;assert.ok(new URL(url).searchParams.get('$select').includes('from'));return {value:[raw]}};
  const result=await createReadAdapter({provider,widgetMetadata:true,mailListMetadata:true,getJson}).inbox();
  assert.equal(calls,1);
  assert.equal(result.rows[0].sender,'Allegro');assert.equal(result.rows[0].senderDomain,'ertesitesek.allegro.hu');
  assert.equal('senderAddress' in result.rows[0],false);
  assert.equal(JSON.stringify(result.rows[0]).includes('notice@'),false);
  const widget=await createReadAdapter({provider,widgetMetadata:true,getJson}).inbox();
  assert.equal('senderDomain' in widget.rows[0],false);
 }
 const transport={readFolderPage:async()=>({data:{value:[raw,{...raw,id:'b',from:{emailAddress:{name:'Allegro',address:'bad@allegro.hu@invalid.example'}}}]},next:null})};
 const rows=(await createFolderReader({folder:'inbox',transport,mailListMetadata:true}).inbox()).rows;
 assert.equal(rows[0].senderDomain,'ertesitesek.allegro.hu');assert.equal('senderDomain' in rows[1],false);
 const plain=(await createFolderReader({folder:'inbox',transport}).inbox()).rows;
 assert.equal('senderDomain' in plain[0],false);
});

 test('Graph exact AdóPraxis hint is browser-only and does not expose mailbox',async()=>{
 const raw={id:'a',subject:'Fixture',receivedDateTime:'2026-12-26T09:00:00Z',isRead:false,from:{emailAddress:{name:'Fixture',address:'ADOPRAXIS@MENEDZSERPRAXIS.HU'}}};
 for(const provider of ['outlook','m365']){const getJson=async()=>({value:[raw,{...raw,id:'b',from:{emailAddress:{name:'AdóPraxis',address:'other@menedzserpraxis.hu'}}}]});const {rows}=await createReadAdapter({provider,widgetMetadata:true,mailListMetadata:true,getJson}).inbox();assert.equal(rows[0].senderBrandHint,'adopraxis');assert.equal(rows[0].senderDomain,'menedzserpraxis.hu');assert.equal('senderAddress' in rows[0],false);assert.equal('senderBrandHint' in rows[1],false);const widget=await createReadAdapter({provider,widgetMetadata:true,getJson}).inbox();assert.equal('senderBrandHint' in widget.rows[0],false);}
 const transport={readFolderPage:async()=>({data:{value:[raw]},next:null})};assert.equal((await createFolderReader({folder:'inbox',transport,mailListMetadata:true}).inbox()).rows[0].senderBrandHint,'adopraxis');assert.equal('senderBrandHint' in (await createFolderReader({folder:'inbox',transport}).inbox()).rows[0],false);
 });

test('Quattro widget brand opt-in derives exact domains without exposing a mailbox field',async()=>{
 const raw={id:'a',subject:'Fixture',receivedDateTime:'2026-12-26T09:00:00Z',isRead:true,from:{emailAddress:{name:'Example',address:'newsletter@news.example.com'}}};
 for(const provider of ['outlook','m365']){
  const getJson=async()=>({value:[raw]});
  const base=(await createReadAdapter({provider,widgetMetadata:true,getJson}).inbox()).rows[0];
  const brand=(await createReadAdapter({provider,widgetMetadata:true,widgetBrandMetadata:true,getJson}).inbox()).rows[0];
  assert.equal(base.senderDomain,undefined);
  assert.equal(brand.senderDomain,'news.example.com');
  assert.equal(brand.senderAddress,undefined);
 }
 for(const [from,expected] of [['Example <mail@news.example.com>','news.example.com'],['mail@news.example.com','news.example.com'],['a@example.com, b@example.net',undefined],['Example',undefined]]){
  let n=0;
  const getJson=async()=>++n===1?{messages:[{id:'a'}]}:{id:'a',internalDate:'1760000000000',labelIds:[],payload:{headers:[{name:'From',value:from}]}};
  const row=(await createReadAdapter({provider:'gmail',widgetMetadata:true,widgetBrandMetadata:true,getJson}).inbox()).rows[0];
  assert.equal(row.senderDomain,expected);
 }
});

test('Quattro widget projection only discloses brand metadata after explicit opt-in and title/detail consent',async()=>{
 const {collectLiveWidget,projectWidgetRequest}=await import('./widget-live.mjs');
 const {accountKey}=await import('./account-model.mjs');
 const profile='z',connectionId='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',provider='outlook';
 const account=accountKey(profile,provider,connectionId);
 const base={version:2,type:'mail',connectionIds:null,maxRows:5,days:7,firstDay:'mon',unreadOnly:false,showTitles:true,showDetails:true,showPreview:false};
 const fixture={profile,connections:[{profile,connectionId,provider,status:'active'}],authorize:async()=>{},now:()=>Date.parse('2026-12-31T09:00:00Z'),read:async(c,kind)=>kind==='count'?{accountKey:account,kind:'folder-count',data:1}:{accountKey:account,kind:'mail',complete:true,rows:[{accountKey:account,profile,kind:'mail',id:'a',title:'Fixture',at:'2026-12-31T08:00:00Z',unread:true,senderDomain:'menedzserpraxis.hu',senderBrandHint:'adopraxis',senderAddress:'private@example.invalid'}]}};
 const explicit=(await collectLiveWidget({...fixture,request:{...base,showBrands:true}})).mail[0];
 assert.equal(explicit.senderDomain,'menedzserpraxis.hu');
 assert.equal(explicit.senderBrandHint,'adopraxis');
 assert.equal(explicit.senderAddress,undefined);
 for(const request of [base,{...base,showBrands:false},{...base,showBrands:true,showTitles:false}]){
  const row=(await collectLiveWidget({...fixture,request})).mail[0];
  assert.equal(row.senderDomain,undefined);assert.equal(row.senderBrandHint,undefined);
 }
 assert.throws(()=>projectWidgetRequest({...base,showBrands:true,showDetails:false}),/invalid_widget_request/);
 assert.throws(()=>projectWidgetRequest({...base,showBrands:'yes'}),/invalid_widget_request/);
});

test('Quattro calendar decorations reuse civil dates, remain optional and never become provider events',async()=>{
 const {collectLiveWidget,projectWidgetRequest}=await import('./widget-live.mjs');
 const fixture={profile:'z',connections:[],authorize:async()=>{},read:async()=>{throw Error('unexpected_read')},now:()=>Date.parse('2026-12-31T09:00:00Z')};
 const request={version:2,type:'month',connectionIds:null,maxRows:5,days:7,firstDay:'mon',unreadOnly:false,showTitles:false,showDetails:false,showPreview:false,monthDate:'2027-01-01',selectedDate:'2027-01-01'};
 const old=await collectLiveWidget({...fixture,request});assert.equal(old.calendarDecorations,undefined);
 const month=await collectLiveWidget({...fixture,request:{...request,showCalendarDecorations:true}});
 assert.equal(month.days.length,42);assert.equal(month.agenda.length,0);
 assert.equal(month.calendarDecorations.find(x=>x.date==='2027-01-01').kind,'holiday');
 assert.equal(month.calendarDecorations.find(x=>x.date==='2027-01-02').kind,'rest');
 const {monthDate,selectedDate,...agendaRequest}=request;
 const agenda=await collectLiveWidget({...fixture,request:{...agendaRequest,type:'agenda',showCalendarDecorations:true}});
 assert.ok(agenda.calendarDecorations.some(x=>x.date==='2027-01-01'&&x.kind==='holiday'));
 assert.ok(agenda.calendarDecorations.every(x=>!Object.hasOwn(x,'itemId')));
 assert.throws(()=>projectWidgetRequest({...agendaRequest,type:'mail',showCalendarDecorations:true}),/invalid_widget_request/);
});

test('Quattro annual family labels only appear with title consent and never as provider events',async()=>{
 const {collectLiveWidget}=await import('./widget-live.mjs');
 const fixture={profile:'m',connections:[],authorize:async()=>{},read:async()=>{throw Error('unexpected_read')},now:()=>Date.parse('2026-12-31T09:00:00Z'),familyDates:[{kind:'birthday',label:'Fixture A',monthDay:'01-01'},{kind:'nameday',label:'Fixture B',monthDay:'01-01'}]};
 const request={version:2,type:'agenda',connectionIds:null,maxRows:5,days:7,firstDay:'mon',unreadOnly:false,showTitles:true,showDetails:false,showPreview:false,showCalendarDecorations:true};
 const visible=await collectLiveWidget({...fixture,request});
 assert.deepEqual(visible.calendarDecorations.filter(x=>x.date==='2027-01-01').map(x=>x.kind),['holiday','birthday','nameday']);
 assert.equal(visible.agenda.length,0);
 const hidden=await collectLiveWidget({...fixture,request:{...request,showTitles:false}});
 assert.ok(hidden.calendarDecorations.every(x=>['holiday','rest','work'].includes(x.kind)));
 const partial=await collectLiveWidget({...fixture,familyDates:[],familyDatesComplete:false,request});
 assert.equal(partial.calendarComplete,false);
});
test('Quattro family read uses transaction-local lease hash and owner filter',async()=>{
 const {readWidgetFamilyDates}=await import('./server/widget-family-read.mjs');
 const calls=[];let released=false;
 const pool={connect:async()=>({query:async(sql,args)=>{calls.push({sql,args});return {rows:sql.startsWith('SELECT kind')?[{kind:'nameday',label:'Fixture',monthDay:'01-01'}]:[]}},release:()=>{released=true}})};
 const secret='a'.repeat(43),ownerId='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
 const out=await readWidgetFamilyDates({pool,secret,profile:'z',ownerId});
 assert.deepEqual(out,[{kind:'nameday',label:'Fixture',monthDay:'01-01'}]);
 assert.equal(calls[0].sql,'BEGIN READ ONLY');assert.equal(calls[1].args[0].length,64);assert.notEqual(calls[1].args[0],secret);
 assert.deepEqual(calls[2].args,[ownerId]);assert.equal(calls[3].sql,'COMMIT');assert.equal(released,true);
 await assert.rejects(readWidgetFamilyDates({pool,secret:'invalid',profile:'z',ownerId}),/unauthorized_profile/);
});


test('recent Gmail window is applied at the provider, preserves archive and paging',async()=>{
 const calls=[];const mailSince='2026-10-03T00:00:00.000Z';
 const adapter=createReadAdapter({provider:'gmail',gmailLabel:'ARCHIVE',mailSince,getJson:async(url)=>{calls.push(new URL(url));return {messages:[],nextPageToken:'next'}}});
 await adapter.inbox({pageSize:50});await adapter.inbox({pageSize:50,cursor:'next'});
 const q='-in:inbox -in:drafts -in:spam -in:trash after:'+Math.floor(Date.parse(mailSince)/1000);
 assert.equal(calls[0].searchParams.get('q'),q);
 assert.equal(calls[0].searchParams.get('maxResults'),'50');
 assert.equal(calls[1].searchParams.get('q'),q);
 assert.equal(calls[1].searchParams.get('pageToken'),'next');
});
test('recent Gmail window preserves label and spam/trash semantics',async()=>{
 let url;const a=createReadAdapter({provider:'gmail',gmailLabel:'TRASH',mailSince:'2026-10-03T00:00:00.000Z',getJson:async(u)=>{url=new URL(u);return {messages:[]}}});
 await a.inbox();assert.equal(url.searchParams.get('labelIds'),'TRASH');assert.equal(url.searchParams.get('includeSpamTrash'),'true');assert.match(url.searchParams.get('q'),/^after:[0-9]+$/);
});
test('recent Graph window filters and sorts server-side for both Microsoft providers',async()=>{
 for(const provider of ['outlook','m365']){
  let url;const mailSince='2026-10-03T00:00:00.000Z';
  const a=createReadAdapter({provider,mailSince,getJson:async(u)=>{url=new URL(u);return {value:[]}}});
  await a.inbox({pageSize:50});
  assert.equal(url.searchParams.get('$filter'),'receivedDateTime ge '+mailSince);
  assert.equal(url.searchParams.get('$orderby'),'receivedDateTime desc');
  assert.equal(url.searchParams.get('$top'),'50');
 }
});
test('old clients retain unlimited date range and existing page size',async()=>{
 let u;const a=createReadAdapter({provider:'gmail',getJson:async(url)=>{u=new URL(url);return {messages:[]}}});await a.inbox();assert.equal(u.searchParams.has('q'),false);assert.equal(u.searchParams.get('maxResults'),'20');
});
test('recent folder reader forwards the same cutoff, including custom folders',async()=>{
 const {createFolderReader,graphFolderPageUrl}=await import('./mail-folders.mjs');
 const mailSince='2026-10-03T00:00:00.000Z';
 for(const folder of ['inbox','sentitems','drafts','id:custom_folder']){
  let opts;const a=createFolderReader({folder,mailSince,transport:{readFolderPage:async(f,o)=>{assert.equal(f,folder);opts=o;return {data:{value:[]},next:null,rejected:false}}}});
  await a.inbox();assert.equal(opts.mailSince,mailSince);
  const u=new URL(graphFolderPageUrl(folder,50,true,mailSince));
  assert.equal(u.searchParams.get('$filter'),'receivedDateTime ge '+mailSince);
  assert.equal(u.searchParams.get('$orderby'),'receivedDateTime desc');
  assert.equal(new URL(graphFolderPageUrl(folder)).searchParams.has('$filter'),false);
 }
});
test('opt-in 50-message snapshot page size does not change legacy Gmail paging',async()=>{
 const {collectSnapshot}=await import('./snapshot-sync.mjs');
 const {accountKey}=await import('./account-model.mjs');
 const account={profile:'z',provider:'gmail',id:'fixture',key:accountKey('z','gmail','fixture')};
 const sizes=[];const adapter={inbox:async(o)=>{sizes.push(o.pageSize);return {rows:[],next:null,warnings:[]}}};
 await collectSnapshot({account,adapter,kind:'mail',maxPages:1});
 await collectSnapshot({account,adapter,kind:'mail',maxPages:1,mailPageSize:50});
 assert.deepEqual(sizes,[undefined,50]);
});

test('mail continuations are owner/session/account/query bound and expire',async()=>{
 const {createMailPageSessions}=await import('./server/mail-page-session.mjs');
 let now=0;const store=createMailPageSessions({now:()=>now,ttlMs:100,maxEntries:2});
 const token=store.issue('z:session1:account1:search','private-provider-token',undefined);
 assert.match(token,/^[a-f0-9]{32}$/);assert.notEqual(token,'private-provider-token');
 assert.equal(store.read(token,'z:session1:account1:search').cursor,'private-provider-token');
 for(const binding of ['m:session1:account1:search','z:session2:account1:search','z:session1:account2:search','z:session1:account1:recent'])assert.throws(()=>store.read(token,binding),/mail_page_expired/);
 now=100;assert.throws(()=>store.read(token,'z:session1:account1:search'),/mail_page_expired/);
});
test('recent mail resumes at provider cursor, never refetching prior pages',async()=>{
 const {collectSnapshot}=await import('./snapshot-sync.mjs');
 const {accountKey}=await import('./account-model.mjs');
 const account={profile:'z',provider:'gmail',id:'fixture',key:accountKey('z','gmail','fixture')};
 const seen=[];const adapter={inbox:async(o)=>{seen.push(o.cursor);return {rows:[],next:o.cursor===null?'page2':null,warnings:[]}}};
 const first=await collectSnapshot({account,adapter,kind:'mail',maxPages:1,mailPageSize:50,returnMailCursor:true});
 assert.equal(first.mailCursor,'page2');
 const second=await collectSnapshot({account,adapter,kind:'mail',maxPages:1,mailPageSize:50,initialMailCursor:first.mailCursor,returnMailCursor:true});
 assert.equal(second.mailCursor,null);assert.deepEqual(seen,[null,'page2']);
});
test('Gmail search uses full mailbox and preserves actual folder hints',async()=>{
 const {readMailboxSearchPage}=await import('./server/mailbox-search.mjs');
 const {accountKey}=await import('./account-model.mjs');
 const {projectMailSearchRow}=await import('./mail-search-model.mjs');
 const account={profile:'m',provider:'gmail',id:'fixture',key:accountKey('m','gmail','fixture')};
 const calls=[];const transport=async(url)=>{const u=new URL(url);calls.push(u);if(calls.length===1)return {messages:[{id:'abc'}],nextPageToken:'next'};return {id:'abc',internalDate:'1500000000000',labelIds:['DRAFT'],payload:{headers:[{name:'Subject',value:'old message'}]}}};
 const page=await readMailboxSearchPage({account,query:'old message',cursor:'previous',transport});
 assert.equal(calls[0].searchParams.get('q'),'old message');assert.equal(calls[0].searchParams.has('labelIds'),false);assert.equal(calls[0].searchParams.get('pageToken'),'previous');
 assert.equal(page.next,'next');assert.equal(projectMailSearchRow(account,page.rows[0]).gmailLabel,'DRAFT');assert.equal(page.rows[0].at,'2017-07-14T02:40:00.000Z');
 assert.throws(()=>projectMailSearchRow({...account,profile:'z'},page.rows[0]),/invalid_live_response/);
});
test('Graph search results preserve known and custom folder routes',async()=>{
 const {readMailboxSearchPage,graphSearchUrl,graphSearchPathAllowed}=await import('./server/mailbox-search.mjs');
 const {accountKey}=await import('./account-model.mjs');
 const account={profile:'z',provider:'outlook',id:'fixture',key:accountKey('z','outlook','fixture')};
 const raw={id:'a',subject:'old message',receivedDateTime:'2017-01-01T00:00:00Z',isRead:true,parentFolderId:'inbox_id'};
 const transport={readGraphMailboxSearch:async()=>({data:{value:[raw,{...raw,id:'b',parentFolderId:'custom_id'}]},next:null,rejected:false}),readMailboxFolderId:async(f)=>f+'_id'};
 const page=await readMailboxSearchPage({account,query:'old message',transport});
 assert.deepEqual(page.rows.map(r=>r.folder),['inbox','id:custom_id']);
 const url=new URL(graphSearchUrl('old message'));
 assert.equal(url.pathname,'/v1.0/me/messages');assert.equal(url.searchParams.get('$search'),'"old message"');assert.equal(url.searchParams.has('$filter'),false);
 assert.equal(graphSearchPathAllowed(url.href),true);
 assert.equal(graphSearchPathAllowed('https://graph.microsoft.com/v1.0/users/other/messages?$top=50','owner'),false);
 assert.equal(graphSearchPathAllowed('https://graph.microsoft.com/v1.0/users/owner/messages?$top=50','owner'),true);
 assert.equal(graphSearchPathAllowed('https://evil.example/v1.0/me/messages?$top=50'),false);
});

test('Gmail optimized pages overlap at most four HTTP metadata reads and preserve order',async()=>{
 const {mapGmailMetadata}=await import('./provider-read.mjs');
 let active=0,peak=0;const r=await mapGmailMetadata([0,1,2,3,4,5],async n=>{active++;peak=Math.max(peak,active);await new Promise(r=>setTimeout(r,5));active--;return n},{parallel:true});
 assert.equal(peak,4);assert.deepEqual(r,[0,1,2,3,4,5]);
});
test('optimized transport serializes authorization but overlaps Gmail HTTP reads',async()=>{
 const {createAccountTransport}=await import('./account-transport.mjs');
 const {accountKey}=await import('./account-model.mjs');
 const account={profile:'z',provider:'gmail',id:'fixture',key:accountKey('z','gmail','fixture')};
 let grants=0,grantPeak=0,http=0,httpPeak=0;
 const transport=createAccountTransport({account,serializeGrants:true,authorize:async()=>{grants++;grantPeak=Math.max(grantPeak,grants);await new Promise(r=>setTimeout(r,3));grants--;return {accountKey:account.key,accessToken:'fixture-token',expiresAt:Date.now()+600000}},fetcher:async()=>{http++;httpPeak=Math.max(httpPeak,http);await new Promise(r=>setTimeout(r,30));http--;return new Response('{}',{status:200})}});
 await Promise.all(['a','b','c','d'].map(id=>transport('https://gmail.googleapis.com/gmail/v1/users/me/messages/'+id+'?format=metadata')));
 assert.equal(grantPeak,1);assert.ok(httpPeak>1&&httpPeak<=4);
});

test('Gmail recent-page sizing is progressive, Microsoft page sizing unchanged',async()=>{
 const {recentPageSize}=await import('./server/gmail-read-performance.mjs');
 assert.equal(recentPageSize('gmail',50),10);
 assert.equal(recentPageSize('outlook',50),50);
 assert.equal(recentPageSize('m365',50),50);
});
test('Gmail performance metrics preserve all authorization calls and exclude private details',async()=>{
 const {createGmailReadTiming}=await import('./server/gmail-read-performance.mjs');
 let tick=0,calls=0;const logs=[];
 const authorize=async()=>{calls++;tick+=17;return {accessToken:'private-token'}};
 const fetcher=async()=>{tick+=23;return {body:'private-mail'}};
 const t=createGmailReadTiming({enabled:true,authorize,fetcher,clock:()=>tick,log:x=>logs.push(x)});
 for(let i=0;i<11;i++){assert.equal((await t.authorize()).accessToken,'private-token');await t.fetcher('https://private-url')}
 t.finish('ok');t.finish('failed');
 assert.equal(calls,11);assert.equal(logs.length,1);
 assert.deepEqual(JSON.parse(logs[0].split(' ')[1]),{outcome:'ok',totalMs:440,grants:11,grantMs:187,requests:11,httpMs:253});
 assert.equal(logs[0].includes('private'),false);
 const disabled=createGmailReadTiming({enabled:false,authorize,fetcher,log:x=>logs.push(x)});
 assert.equal(disabled.authorize,authorize);assert.equal(disabled.fetcher,fetcher);disabled.finish('ok');assert.equal(logs.length,1);
});
