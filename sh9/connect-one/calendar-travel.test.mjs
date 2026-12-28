import {test} from 'node:test';
import assert from 'node:assert/strict';
import {straightLineKm,verifiedDeviceFix,makeCalendarHandoff} from './calendar-travel.mjs';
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
 const now=Date.parse('2026-12-28T08:00:00Z'),destination={name:'Example',lat:47,lng:19};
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
