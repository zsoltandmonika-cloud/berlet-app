import test from 'node:test';
import assert from 'node:assert/strict';
import {familyDateInput,projectFamilyDates,familyDateMatches} from './calendar-family.mjs';
import {familyCelebrationsForDay} from './calendar-holiday.mjs';
const owner='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const id='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const raw={id,owner_user_id:owner,kind:'birthday',label:'Fixture A',month_day:'01-06'};
test('valid annual dates, leap day, duplicate comparison and no birth year',()=>{
 assert.deepEqual(familyDateInput({kind:'birthday',label:' Fixture A ',monthDay:'01-06'}),{kind:'birthday',label:'Fixture A',monthDay:'01-06'});
 assert.equal(familyDateInput({kind:'nameday',label:'Fixture B',monthDay:'02-29'}).monthDay,'02-29');
 for(const day of ['02-30','04-31','00-01','13-01','01-00','1-2','2027-01-06'])assert.throws(()=>familyDateInput({kind:'birthday',label:'Fixture',monthDay:day}));
 assert.throws(()=>familyDateInput({kind:'other',label:'Fixture',monthDay:'01-06'}));
 assert.equal(familyDateMatches({kind:'birthday',label:'Fixture A',monthDay:'01-06'},{kind:'nameday',label:'Fixture A',monthDay:'01-06'}),false);
});
test('owner isolation rejects the whole foreign response, empty results and annual recurrence',()=>{
 const rows=projectFamilyDates([raw],owner);
 assert.equal(rows[0].id,id);
 assert.equal(familyCelebrationsForDay('2027-01-06',rows).length,1);
 assert.equal(familyCelebrationsForDay('2028-01-06',rows).length,1);
 assert.equal(familyCelebrationsForDay('2027-01-07',rows).length,0);
 assert.deepEqual(projectFamilyDates([],owner),[]);
 assert.throws(()=>projectFamilyDates([raw,{...raw,owner_user_id:'cccccccc-cccc-4ccc-8ccc-cccccccccccc'}],owner));
 assert.throws(()=>projectFamilyDates(Array(201).fill(raw),owner));
});
