import {test} from 'node:test';
import assert from 'node:assert/strict';
import {straightLineKm,verifiedDeviceFix,makeCalendarHandoff,calendarEventRef,projectCalendarRouteReturn,routeMatchesEvent,departureReminderMinutes,departureReminderDraft} from './calendar-travel.mjs';
import {projectCalendarReminders,readProviderReminders} from './calendar-reminders.mjs';
test('distance is measured on the globe, not a road estimate',()=>{
 assert.equal(straightLineKm({lat:0,lng:0},{lat:0,lng:0}),0);
 assert.ok(Math.abs(straightLineKm({lat:0,lng:0},{lat:1,lng:0})-111.195)<0.01);
 assert.equal(straightLineKm({lat:91,lng:0},{lat:0,lng:0}),null);
});
test('only fresh accurate device coordinates qualify',()=>{
 const now=100000,p={timestamp:now,coords:{latitude:47,longitude:19,accuracy:20}};
 assert.deepEqual(verifiedDeviceFix(p,now),{lat:47,lng:19});
 assert.equal(verifiedDeviceFix({...p,timestamp:now-21000},now),null);
 assert.equal(verifiedDeviceFix({...p,coords:{...p.coords,accuracy:120}},now),null);
});
test('calendar handoff is profile-bound, destination only, Budapest arrival with buffer',()=>{
 const now=Date.parse('2026-12-29T08:00:00Z'),destination={name:'Example',lat:47,lng:19};
 const draft=makeCalendarHandoff({destination,profile:'m',eventStart:'2026-12-30T11:00:00Z',now});
 assert.equal(draft.mode,'arrive');assert.equal(draft.date,'2026-12-30');assert.equal(draft.time,'11:50');
 assert.equal(draft.from,'');assert.equal(draft.verified.origin,undefined);assert.equal(draft.profile,'m');
 assert.equal(makeCalendarHandoff({destination,profile:'x',eventStart:'2026-12-30T11:00:00Z',now}),null);
 assert.equal(makeCalendarHandoff({destination,profile:'m',eventStart:'2026-12-27T11:00:00Z',now}).mode,'now');
});
test('reminder metadata preserves unknown, empty and multiple',()=>{
 assert.equal(projectCalendarReminders(undefined),null);
 assert.deepEqual(readProviderReminders('outlook',{isReminderOn:false}),{source:'provider',items:[]});
 assert.equal(readProviderReminders('gmail',{reminders:{useDefault:true}}),null);
 const r=readProviderReminders('gmail',{reminders:{useDefault:false,overrides:[{method:'popup',minutes:60},{method:'email',minutes:120}]}});
 assert.equal(r.items.length,2);
 assert.equal(projectCalendarReminders({source:'custom',items:[{method:'popup',minutes:-1}]}),null);
});

const event={profile:'m',provider:'gmail',connectionId:'cccccccc-cccc-4ccc-8ccc-cccccccccccc',ownerId:'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',sessionId:'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',itemId:'fixture',at:'2026-12-30T11:00:00Z',location:'Example'};
const now=Date.parse('2026-12-29T08:00:00Z');
const route={event,source:'BKK_GTFS',created:now,generatedAt:now-60000,departure:Date.parse('2026-12-30T10:20:00Z'),arrival:Date.parse('2026-12-30T10:50:00Z'),walkEstimated:true};
test('return uses fresh official timetable data, correct event, and 10 minute arrival buffer',()=>{
 assert.ok(projectCalendarRouteReturn(route,now));
 assert.equal(departureReminderMinutes(route,now),40);
 assert.ok(routeMatchesEvent(route,event,now));
 for(const patch of [{profile:'z'},{location:'Different'},{at:'2026-12-30T12:00:00Z'},{sessionId:event.ownerId}])assert.equal(routeMatchesEvent(route,{...event,...patch},now),null);
 for(const patch of [{source:'estimated'},{created:now-600001},{generatedAt:now-31*3600000},{arrival:Date.parse('2026-12-30T10:51:00Z')},{departure:now-1}])assert.equal(projectCalendarRouteReturn({...route,...patch},now),null);
 assert.equal(calendarEventRef({...event,connectionId:'foreign'}),null);
 assert.equal(makeCalendarHandoff({destination:{name:'Example',lat:47,lng:19},profile:'m',eventStart:'2026-12-31T11:00:00Z',now}).mode,'now');
});
test('departure reminders preserve existing settings and never silently replace Outlook reminder',()=>{
 const google={source:'default',items:[{method:'popup',minutes:15}]};
 assert.deepEqual(departureReminderDraft('gmail',google,40),{status:'ready',items:[{method:'popup',minutes:15},{method:'popup',minutes:40}],changesDefaults:true});
 assert.equal(departureReminderDraft('gmail',google,15).status,'exists');
 assert.equal(departureReminderDraft('outlook',{source:'provider',items:[{method:'notification',minutes:15}]},40).status,'full');
 assert.deepEqual(departureReminderDraft('outlook',{source:'provider',items:[]},40).items,[{method:'notification',minutes:40}]);
});
