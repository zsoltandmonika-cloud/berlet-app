import {test} from 'node:test';
import assert from 'node:assert/strict';
import {calendarWallTimeCandidates,resolveCalendarWallTime,calendarDraftInterval,endForDuration,quickCalendarDraft,shiftCalendarDate,QUICK_DURATIONS} from './calendar-edit-time.mjs';
test('Budapest wall clock round trip, explicit zone',()=>{
 assert.equal(resolveCalendarWallTime('2026-12-28','14:00'),'2026-12-28T13:00:00.000Z');
 assert.equal(resolveCalendarWallTime('2026-07-28','14:00'),'2026-07-28T12:00:00.000Z');
 assert.throws(()=>resolveCalendarWallTime('2026-02-30','12:00'),/invalid_calendar_time/);
});
test('DST gaps and overlap cannot silently choose',()=>{
 assert.deepEqual(calendarWallTimeCandidates('2026-03-29','02:30'),[]);
 assert.throws(()=>resolveCalendarWallTime('2026-03-29','02:30'),/calendar_dst_gap/);
 assert.deepEqual(calendarWallTimeCandidates('2026-10-25','02:30'),['2026-10-25T00:30:00.000Z','2026-10-25T01:30:00.000Z']);
 assert.throws(()=>resolveCalendarWallTime('2026-10-25','02:30'),/calendar_dst_ambiguous/);
 assert.equal(resolveCalendarWallTime('2026-10-25','02:30','Europe/Budapest','later'),'2026-10-25T01:30:00.000Z');
});
test('duration across midnight and DST preserves elapsed time',()=>{
 assert.deepEqual(endForDuration({date:'2026-12-28',time:'23:45',minutes:30}),{date:'2026-12-29',time:'00:15',instant:'2026-12-28T23:15:00.000Z'});
 assert.equal(endForDuration({date:'2026-03-29',time:'01:45',minutes:30}).time,'03:15');
 assert.equal(endForDuration({date:'2026-10-25',time:'02:30',choice:'earlier',minutes:60}).choice,'later');
});
test('all-day uses exclusive date end and validates dates',()=>{
 assert.deepEqual(calendarDraftInterval({startDate:'2026-03-29',endDate:'2026-03-30',allDay:true}),{allDay:true,startDate:'2026-03-29',endDate:'2026-03-30',zone:'Europe/Budapest'});
 assert.throws(()=>calendarDraftInterval({startDate:'2026-03-29',endDate:'2026-03-29',allDay:true}),/invalid_calendar_interval/);
 assert.equal(shiftCalendarDate('2026-12-31',1),'2027-01-01');
});
test('quick create default and selected slot',()=>{
 assert.deepEqual(QUICK_DURATIONS,[15,30,45,60,90,120]);
 const q=quickCalendarDraft({now:Date.parse('2026-12-28T12:07:00Z')});
 assert.equal(q.startTime,'13:15');assert.equal(q.endTime,'14:15');
 const slot=quickCalendarDraft({now:Date.parse('2026-12-28T12:07:00Z'),selectedDate:'2026-12-30',selectedTime:'18:05',minutes:45});
 assert.equal(slot.startDate,'2026-12-30');assert.equal(slot.endTime,'18:50');
});
