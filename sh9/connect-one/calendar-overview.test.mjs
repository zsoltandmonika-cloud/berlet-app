import test from 'node:test';
import assert from 'node:assert/strict';
import {
 calendarMonthGrid,calendarMonthWindow,calendarAgendaWindow,calendarMonthLabel,
 calendarTodayMonth,calendarTodayKey,calendarShiftMonth,calendarEventDayKey
} from './calendar-overview.mjs';

test('month grid is a stable 42-cell Monday-first view across year boundaries',()=>{
 const days=calendarMonthGrid('2027-01');
 assert.equal(days.length,42);
 assert.equal(days[0].date,'2026-12-28');
 assert.equal(days[0].outside,true);
 assert.equal(days[3].date,'2026-12-31');
 assert.equal(days[4].date,'2027-01-01');
 assert.equal(days[4].outside,false);
 assert.equal(days[41].date,'2027-02-07');
});
test('Sunday-first grid and leap-year February are correct',()=>{
 const sun=calendarMonthGrid('2026-03','sun');
 assert.equal(sun[0].date,'2026-03-01');
 const leap=calendarMonthGrid('2028-02');
 assert.equal(leap.filter(x=>!x.outside).length,29);
});
test('month window safely covers the complete visible grid and Budapest day edges',()=>{
 const w=calendarMonthWindow('2027-01');
 assert.equal(w.start,'2026-12-27T12:00:00.000Z');
 assert.equal(w.end,'2027-02-08T12:00:00.000Z');
});
test('agenda window is bounded and covers local Budapest day edges',()=>{
 const w=calendarAgendaWindow(new Date('2026-12-28T10:00:00Z'),7);
 assert.equal(w.start,'2026-12-27T12:00:00.000Z');
 assert.equal(w.end,'2027-01-05T12:00:00.000Z');
 assert.throws(()=>calendarAgendaWindow(new Date(),0),/invalid_calendar_window/);
});
test('Budapest local date, labels and month navigation',()=>{
 assert.equal(calendarEventDayKey('2026-12-28T23:30:00Z'),'2026-12-29');
 assert.equal(calendarTodayKey(new Date('2026-12-28T10:00:00Z')),'2026-12-28');
 assert.equal(calendarTodayMonth(new Date('2026-12-31T23:30:00Z')),'2027-01');
 assert.equal(calendarShiftMonth('2026-12',1),'2027-01');
 assert.equal(calendarShiftMonth('2027-01',-1),'2026-12');
 assert.match(calendarMonthLabel('2026-12','hu-HU'),/2026/);
});
test('invalid months and week starts fail closed',()=>{
 assert.throws(()=>calendarMonthGrid('2026-13'),/invalid_calendar_month/);
 assert.throws(()=>calendarMonthGrid('2026-01','fri'),/invalid_calendar_week_start/);
});

import {calendarEventOccursOn,calendarEventAgendaDay} from './calendar-overview.mjs';
test('all-day multi-day events cover every date, exclusive end; ongoing events remain in agenda',()=>{
 const e={allDay:true,startDate:'2027-03-27',endDate:'2027-03-30',start:'2027-03-26T23:00:00Z'};
 assert.equal(calendarEventOccursOn(e,'2027-03-26'),false);
 assert.equal(calendarEventOccursOn(e,'2027-03-27'),true);
 assert.equal(calendarEventOccursOn(e,'2027-03-29'),true);
 assert.equal(calendarEventOccursOn(e,'2027-03-30'),false);
 assert.equal(calendarEventAgendaDay(e,'2027-03-28'),'2027-03-28');
 assert.equal(calendarEventAgendaDay(e,'2027-03-30'),null);
});

import {calendarAgendaEnd,calendarAgendaPage} from './calendar-overview.mjs';
test('annual agenda uses contiguous bounded civil-date pages through December 31',()=>{
 for(const start of ['2027-01-01','2028-02-01','2027-10-15','2027-11-30','2026-12-31']){
  const end=calendarAgendaEnd(start);
  assert.equal(end,start==='2026-12-31'?'2027-12-31':start.slice(0,4)+'-12-31');
  let next=start,previous=null,count=0;
  while(next){
   const page=calendarAgendaPage(next,end);
   assert.equal(page.first,next);
   assert.ok(page.through<=end);
   assert.ok(Date.parse(page.through)-Date.parse(page.first)<=30*86400000);
   if(previous)assert.equal(Date.parse(page.first)-Date.parse(previous),86400000);
   previous=page.through;next=page.next;assert.ok(++count<=13);
  }
  assert.equal(previous,end);
 }
 assert.throws(()=>calendarAgendaPage('2027-02-30','2027-12-31'),/invalid_calendar_window/);
 assert.throws(()=>calendarAgendaPage('2027-12-31','2027-01-01'),/invalid_calendar_window/);
});
