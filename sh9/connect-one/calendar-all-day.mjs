// Floating calendar dates, not departure instants. End is exclusive.
export function validCalendarDate(s){
 if(typeof s!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(s)||!Number.isFinite(Date.parse(s+'T00:00:00Z')))return false;
 return new Date(s+'T00:00:00Z').toISOString().slice(0,10)===s;
}
export function allDayDateFields(input){
 if(input.allDay!==true)return {};
 const {startDate,endDate}=input;
 if(!validCalendarDate(startDate)||!validCalendarDate(endDate)||endDate<=startDate)throw Error('invalid_interval');
 return {allDay:true,startDate,endDate};
}
export function providerAllDayDates(provider,row){
 if(provider==='gmail')return allDayDateFields({allDay:true,startDate:row.start?.date,endDate:row.end?.date});
 const zone=v=>({'Central Europe Standard Time':'Europe/Budapest','Central European Standard Time':'Europe/Warsaw','W. Europe Standard Time':'Europe/Berlin','GMT Standard Time':'Europe/London','Eastern Standard Time':'America/New_York','Pacific Standard Time':'America/Los_Angeles','UTC':'UTC'}[v]??v);
 const z=zone(row.originalStartTimeZone),e=zone(row.originalEndTimeZone);
 if(typeof z!=='string'||z!==e)throw Error('invalid_interval');
 function local(v){
  if(v?.timeZone!=='UTC'||typeof v.dateTime!=='string')throw Error('invalid_interval');
  const ts=Date.parse(v.dateTime.endsWith('Z')?v.dateTime:v.dateTime+'Z');
  if(!Number.isFinite(ts))throw Error('invalid_interval');
  const p=Object.fromEntries(new Intl.DateTimeFormat('en-CA',{timeZone:z,calendar:'gregory',numberingSystem:'latn',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'}).formatToParts(new Date(ts)).map(x=>[x.type,x.value]));
  if(p.hour!=='00'||p.minute!=='00'||p.second!=='00'||ts%1000!==0)throw Error('invalid_interval');
  return p.year+'-'+p.month+'-'+p.day;
 }
 return allDayDateFields({allDay:true,startDate:local(row.start),endDate:local(row.end)});
}
