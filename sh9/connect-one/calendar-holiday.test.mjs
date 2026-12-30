import test from 'node:test';
import assert from 'node:assert/strict';
import {easterSunday,hungarianHolidayDay,annualScheduleVerified,familyCelebrationsForDay} from './calendar-holiday.mjs';

test('verified 2026 law and 2027 statutory holidays and connected long weekends',()=>{
 const checks=[["2027-01-01","holiday"],["2027-01-02","rest"],["2027-01-03","rest"],["2027-01-09",null],["2027-01-10",null],["2027-03-26","holiday"],["2027-03-27","rest"],["2027-03-28","holiday"],["2027-03-29","holiday"],["2027-05-15","rest"],["2027-05-16","holiday"],["2027-05-17","holiday"],["2026-01-10","work"],["2026-08-08","work"],["2026-08-21","rest"],["2026-12-12",null],["2026-12-24","holiday"],["2026-12-27","rest"],["2027-05-01","holiday"],["2027-05-02",null],["2027-02-29",null]];
 for(const [date,expected] of checks)assert.equal(hungarianHolidayDay(date)?.kind??null,expected,date);
 assert.equal(easterSunday(2027),'2027-03-28');
 assert.equal(hungarianHolidayDay('2027-03-28').statutory,false);
 assert.equal(hungarianHolidayDay('2027-03-29').statutory,true);
 assert.equal(annualScheduleVerified(2026),true);
 assert.equal(annualScheduleVerified(2027),false);
});
test('private annual celebration inputs retain overlapping categories and do not infer birth years',()=>{
 const rows=[{kind:'birthday',label:'Fixture A',monthDay:'01-06'},{kind:'nameday',label:'Fixture B',monthDay:'01-06'},{kind:'unknown',label:'Fixture C',monthDay:'01-06'}];
 assert.deepEqual(familyCelebrationsForDay('2027-01-06',rows).map(x=>x.kind),['birthday','nameday']);
 assert.equal(familyCelebrationsForDay('2028-01-06',rows).length,2);
 assert.equal(familyCelebrationsForDay('2027-01-07',rows).length,0);
 assert.equal(familyCelebrationsForDay('2027-01-06').length,0);
});
