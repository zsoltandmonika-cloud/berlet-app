import {test} from 'node:test';
import assert from 'node:assert/strict';
import {calendarEditorPayload} from './calendar-full-editor.mjs';
const interval={startDate:'2026-12-29',startTime:'14:00',endDate:'2026-12-29',endTime:'15:00',zone:'Europe/Budapest',allDay:false};
const values={title:'Fixture',description:'Text',location:'Location',interval,attendees:[{email:'one@example.com',optional:false}],reminders:null};
const original={...values,eventId:'fixture',revision:'"v1"',descriptionEditable:true};
const args={provider:'gmail',requestId:'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',confirmed:true,notifyGuests:true,values};
test('create requires explicit confirmation and returns complete draft',()=>{
 const op=calendarEditorPayload(args);assert.equal(op.action,'create');assert.deepEqual(op.fields.interval,interval);assert.equal(op.fields.attendees[0].email,'one@example.com');
 assert.throws(()=>calendarEditorPayload({...args,confirmed:false}));assert.throws(()=>calendarEditorPayload({...args,notifyGuests:false}),/calendar_guest_confirmation_required/);
});
test('edit is an exact changed-fields patch, no accidental time or attendee overwrite',()=>{
 assert.equal(calendarEditorPayload({...args,original}),null);
 const op=calendarEditorPayload({...args,original,values:{...values,title:'Changed'}});
 assert.deepEqual(op.fields,{title:'Changed'});assert.equal(op.expectedRevision,'"v1"');
});
test('unknown interval and provider body remain unchanged',()=>{
 const o={...original,description:null,descriptionEditable:false,interval:null};
 const draft={...values,description:'',interval:null,title:'Changed'};
 assert.deepEqual(calendarEditorPayload({...args,original:o,values:draft}).fields,{title:'Changed'});
 assert.throws(()=>calendarEditorPayload({...args,original:o,values:{...draft,interval}}),/calendar_event_not_editable/);
});
test('duplicate or malformed recipients rejected',()=>{
 for(const attendees of [[{email:'not valid',optional:false}],[...values.attendees,{email:'ONE@example.com',optional:true}]])assert.throws(()=>calendarEditorPayload({...args,values:{...values,attendees}}));
});

test('recurring event payload explicit scope and recurrence change',()=>{
 const r={frequency:'weekly',interval:1,count:8},master={...original,editScope:'series',recurrence:r,recurrenceEditable:true};
 assert.equal(calendarEditorPayload({...args,original:master,values:{...values,recurrence:r}}),null);
 const op=calendarEditorPayload({...args,original:master,values:{...values,recurrence:{...r,count:9}}});
 assert.equal(op.scope,'series');assert.deepEqual(op.fields,{recurrence:{...r,count:9}});
 const instance={...original,editScope:'occurrence'};
 assert.equal(calendarEditorPayload({...args,original:instance,values:{...values,title:'Changed'}}).scope,'occurrence');
 assert.throws(()=>calendarEditorPayload({...args,original:{...original,organizer:false},values}),/calendar_event_not_editable/);
});
