import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {AGENDA,selectNextEvent,collectNextEvent,eventAlive,eventLabel,eventHref} from '../launcher-next-event-model.mjs';
import {attachNextEvent} from '../launcher-next-event.mjs';
import {saveLauncherUnread} from '../connect-one/launcher-unread-cache.mjs';
const m={profile:'m',provider:'outlook',connectionId:'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',status:'active'};
const z={profile:'z',provider:'gmail',connectionId:'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',status:'active'};
const g={profile:'m',provider:'gmail',connectionId:'cccccccc-cccc-4ccc-8ccc-cccccccccccc',status:'active'};
const key=c=>JSON.stringify([c.profile,c.provider,c.connectionId]);
const event=(c,id,start,end,extra={})=>({id,title:'Fixture '+id,kind:'calendar',profile:c.profile,accountKey:key(c),start,end,...extra});
const now=Date.parse('2026-12-28T15:00:00Z');
const next=event(m,'one','2026-12-28T15:30:00Z','2026-12-28T16:30:00Z');
const later=event(g,'two','2026-12-30T15:00:00Z','2026-12-30T17:00:00Z');
const expired=event(m,'old','2026-12-28T13:00:00Z','2026-12-28T15:00:00Z');
const foreign=event(z,'other','2026-12-28T15:01:00Z','2026-12-28T16:00:00Z');
const apiFor=(rows=[m,g],records=[next,later],complete=true)=>({
 async connections(){return rows},
 async snapshot(p,c,options){assert.equal(p,c.profile);assert.equal(options.kind,'calendar');assert.equal(options.maxPages,10);return {accountKey:key(c),kind:'calendar',rows:records.filter(r=>r.accountKey===key(c)),complete}}
});
test('Select earliest live or upcoming event from the active profile; never show an ended or foreign event',()=>{
 assert.equal(selectNextEvent([{c:g,event:later},{c:m,event:expired},{c:z,event:foreign},{c:m,event:next}],'m',now).event.id,'one');
 assert.equal(selectNextEvent([{c:m,event:next}],'z',now),null);
 assert.equal(eventAlive(expired,now),false);
 assert.equal(eventAlive(next,Date.parse('2026-12-28T16:00:00Z')),true);
});
test('Budapest winter and summer local time, plus floating all-day dates',()=>{
 assert.equal(eventLabel(later),'2026.12.30. · 16:00');
 assert.equal(eventLabel({...later,start:'2026-07-12T14:00:00Z'}),'2026.07.12. · 16:00');
 const all={...later,allDay:true,startDate:'2026-12-28',endDate:'2026-12-29'};
 assert.equal(eventLabel(all),'2026.12.28. · Egész nap');
 assert.equal(eventAlive(all,Date.parse('2026-12-28T22:59:59Z')),true);
 assert.equal(eventAlive(all,Date.parse('2026-12-28T23:00:00Z')),false);
});
test('Existing fragment handoff uses only profile-bound event metadata and keeps title out of URL',()=>{
 const href=eventHref({c:m,event:next},'m'), encoded=href.split('#sho-co-item-')[1];
 assert.ok(href.startsWith('./connect-one/live.html?widgetHome=calendar#'));
 assert.deepEqual(JSON.parse(Buffer.from(encoded,'base64url').toString()),{profile:'m',provider:'outlook',connectionId:m.connectionId,itemId:next.id,kind:'calendar',at:next.start});
 assert.equal(eventHref({c:m,event:next},'z'),AGENDA);
});
test('Collect read-only from all active accounts and fail closed on partial or unauthorized data',async()=>{
 const result=await collectNextEvent(apiFor(),'m',{now:()=>now});
 assert.equal(result.next.event.id,'one');assert.equal(result.complete,true);
 assert.equal((await collectNextEvent(apiFor([m,g],[next,later],false),'m',{now:()=>now})).complete,false);
 await assert.rejects(collectNextEvent(apiFor([m,z]),'m'),/unauthorized_profile/);
 const corrupted={...apiFor([m]),snapshot:async()=>({accountKey:key(m),kind:'calendar',rows:[foreign],complete:true})};
 await assert.rejects(collectNextEvent(corrupted,'m'),/unauthorized_profile/);
 const abort=new AbortController();abort.abort();
 await assert.rejects(collectNextEvent(apiFor(),'m',{signal:abort.signal}),/request_aborted/);
});
function fixture(){
 const attrs=new Map(),card=Object.assign(new EventTarget(),{dataset:{},setAttribute:(k,v)=>attrs.set(k,v),removeAttribute:k=>attrs.delete(k)});
 const doc=Object.assign(new EventTarget(),{hidden:false});
 const win=Object.assign(new EventTarget(),{setTimeout:()=>1,clearTimeout:()=>{}});
 let p='m';
 const value={textContent:''},sub={textContent:''};
 return {attrs,card,doc,win,value,sub,profile:()=>p,setProfile:v=>{p=v;win.dispatchEvent(new Event('sh9:profilechange'))}};
}
test('Profile changes immediately clear old title and deep link, including in-flight results',async()=>{
 const f=fixture();let unblock;const hold=new Promise(r=>unblock=r);
 const getSession=async()=>({ownerId:'owner',sessionId:'session'});
 const api={...apiFor([m],[next]),snapshot:async(...a)=>{await hold;return apiFor([m],[next]).snapshot(...a)}};
 const a=attachNextEvent({...f,lang:()=> 'hu',now:()=>now,getRuntime:async()=>({getSession,api})});
 const request=a.refresh();await Promise.resolve();await Promise.resolve();await Promise.resolve();f.setProfile('z');unblock();await request;
 assert.equal(f.value.textContent,'SHO Calendar');assert.equal(f.attrs.get('href'),AGENDA);assert.notEqual(f.sub.textContent,next.title);
});
test('Ready card uses same direct event handoff; hidden page and partial data clear content',async()=>{
 const f=fixture();let complete=true;
 const getSession=async()=>({ownerId:'owner',sessionId:'session'});
 const api={...apiFor([m],[next]),snapshot:async(...a)=>apiFor([m],[next],complete).snapshot(...a)};
 const a=attachNextEvent({...f,lang:()=> 'hu',now:()=>now,getRuntime:async()=>({getSession,api})});
 await a.refresh();assert.equal(f.card.dataset.status,'ready');assert.equal(f.sub.textContent,next.title);assert.equal(f.attrs.get('href'),eventHref({c:m,event:next},'m'));
 f.doc.hidden=true;f.doc.dispatchEvent(new Event('visibilitychange'));assert.equal(f.attrs.get('href'),AGENDA);assert.notEqual(f.sub.textContent,next.title);
 f.doc.hidden=false;complete=false;await a.refresh();assert.equal(f.card.dataset.status,'error');assert.equal(f.attrs.get('href'),AGENDA);
});
test('Launcher contains internal fallback link; legacy OAuth is disabled on regular launcher only',()=>{
 const html=readFileSync(new URL('../index.html',import.meta.url),'utf8'),legacy=readFileSync(new URL('../cc-pilot/outlook-agenda-v1.js',import.meta.url),'utf8');
 assert.match(html,/id="sh9CalendarCell" href="\.\/connect-one\/live\.html\?officeView=calendar"[^>]*data-calendar-source="connect-one"/);
 assert.match(html,/type="module" src="\.\/launcher-next-event\.mjs\?v=2-unread"/);
 assert.match(legacy,/if\(card\.dataset\.calendarSource==='connect-one'&&!ADMIN_PREVIEW\)return;/);
});

test('Native event handoff is supported by current Connect One consumer, without changing its code',()=>{
 const live=readFileSync(new URL('../connect-one/live-page.mjs',import.meta.url),'utf8');
 assert.match(live,/sho-co-item-/);
 assert.match(live,/item\.profile!==p\|\|item\.kind!==widgetHome/);
 assert.match(live,/c\.profile===p&&c\.provider===item\.provider&&c\.connectionId===item\.connectionId&&c\.status==='active'/);
 assert.match(live,/result\.rows\.find\(r=>r\.id===item\.itemId\)/);
 assert.match(live,/openCalendarEvent\(c,event,\(\)=>showCalendar\(calendarOverviewMode\)\)/);
});

test('Launcher badge uses existing verified session only and never requests mail',async()=>{
 const f=fixture(),mstore=new Map(),session={ownerId:'owner',sessionId:'session'};
 f.win.sessionStorage={getItem:k=>mstore.get(k)??null,setItem:(k,v)=>mstore.set(k,v),removeItem:k=>mstore.delete(k)};
 saveLauncherUnread(f.win.sessionStorage,'m',session,[60,45],2,now);
 saveLauncherUnread(f.win.sessionStorage,'z',session,[2],1,now);
 const attrs=new Map(),badge={hidden:true,dataset:{},textContent:'',setAttribute:(k,v)=>attrs.set(k,v),removeAttribute:k=>attrs.delete(k)};
 const a=attachNextEvent({...f,unreadBadge:badge,lang:()=> 'hu',now:()=>now,getRuntime:async()=>({getSession:async()=>session,api:apiFor([m],[next])})});
 assert.equal(badge.hidden,true);await a.refresh();assert.equal(badge.hidden,false);assert.equal(badge.textContent,'99+');assert.equal(badge.dataset.profile,'m');
 f.setProfile('z');assert.equal(badge.hidden,true);assert.equal(badge.textContent,'');
});
