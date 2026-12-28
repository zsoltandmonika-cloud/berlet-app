'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {localDateKey,monthGrid,monthWindow,monthLabel,weekdayLabels,dateLabel}=require('./calendar-view.mjs');

test('month grid is a stable six-week Monday-first Budapest calendar',()=>{
  const grid=monthGrid('2026-12-15T12:00:00+01:00','mon');
  assert.equal(grid.length,42);
  assert.equal(grid[0].date,'2026-11-30');
  assert.equal(grid[1].date,'2026-12-01');
  assert.equal(grid[41].date,'2027-01-10');
  assert.equal(grid[0].outside,true);
  assert.equal(grid[1].outside,false);
  assert.equal(grid[41].outside,true);
});

test('month grid supports Sunday-first layouts',()=>{
  const grid=monthGrid('2026-12-15T12:00:00+01:00','sun');
  assert.equal(grid[0].date,'2026-11-29');
  assert.equal(grid[1].date,'2026-11-30');
  assert.equal(grid[2].date,'2026-12-01');
});

test('month request window covers all 42 displayed Budapest-local days',()=>{
  const window=monthWindow('2026-12-15T12:00:00+01:00','mon');
  assert.ok(Date.parse(window.start)<Date.parse('2026-11-30T00:00:00Z'));
  assert.ok(Date.parse(window.end)>Date.parse('2027-01-11T00:00:00Z'));
});

test('date projection respects Europe/Budapest midnight and month labels',()=>{
  assert.equal(localDateKey('2026-12-31T23:30:00Z'),'2027-01-01');
  assert.match(monthLabel('2026-12-15T12:00:00+01:00'),'2026');
  assert.equal(dateLabel('2026-12-01').includes('december'),true);
  assert.equal(weekdayLabels('hu-HU','mon').length,7);
});
