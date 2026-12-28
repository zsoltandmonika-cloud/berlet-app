// Deliberately bounded recurrence presets; no lossy conversion of arbitrary RRULEs.
const weekdays=['sunday','monday','tuesday','wednesday','thursday','friday','saturday'];
const types={daily:'daily',weekly:'weekly',monthly:'absoluteMonthly',yearly:'absoluteYearly'};
function fail(){throw Error('invalid_calendar_recurrence')}
function date(value){if(typeof value!=='string'||!/^20\d{2}-\d{2}-\d{2}$/.test(value))fail();const d=new Date(value+'T00:00:00Z');if(!Number.isFinite(d.getTime())||d.toISOString().slice(0,10)!==value)fail();return d}
export function normalizeRecurrence(value){
 if(value===null)return null;
 if(!value||typeof value!=='object'||Array.isArray(value)||Object.keys(value).some(k=>!['frequency','interval','count'].includes(k))||!Object.hasOwn(types,value.frequency)||!Number.isInteger(value.interval)||value.interval<1||value.interval>30||value.count!==null&&(!Number.isInteger(value.count)||value.count<2||value.count>365))fail();
 return {frequency:value.frequency,interval:value.interval,count:value.count};
}
export function recurrenceBody(provider,value,interval){
 const r=normalizeRecurrence(value);
 if(r===null)return {recurrence:provider==='gmail'?[]:null};
 if(!interval||typeof interval.zone!=='string')fail();
 const d=date(interval.startDate);
 // Avoid differing provider semantics for days that do not exist every month/year.
 if(r.frequency==='monthly'&&d.getUTCDate()>28||r.frequency==='yearly'&&d.getUTCMonth()===1&&d.getUTCDate()===29)throw Error('calendar_recurrence_unsupported');
 if(provider==='gmail'){
  return {recurrence:['RRULE:FREQ='+r.frequency.toUpperCase()+';INTERVAL='+r.interval+(r.count===null?'':';COUNT='+r.count)]};
 }
 const pattern={type:types[r.frequency],interval:r.interval};
 if(r.frequency==='weekly')Object.assign(pattern,{daysOfWeek:[weekdays[d.getUTCDay()]],firstDayOfWeek:'monday'});
 if(r.frequency==='monthly'||r.frequency==='yearly')pattern.dayOfMonth=d.getUTCDate();
 if(r.frequency==='yearly')pattern.month=d.getUTCMonth()+1;
 return {recurrence:{pattern,range:{type:r.count===null?'noEnd':'numbered',startDate:interval.startDate,recurrenceTimeZone:interval.zone,...(r.count===null?{}:{numberOfOccurrences:r.count})}}};
}
export function describeRecurrence(provider,row){
 if(provider==='gmail'){
  const values=row.recurrence;
  if(!Array.isArray(values)||values.length!==1)return null;
  const m=/^RRULE:FREQ=(DAILY|WEEKLY|MONTHLY|YEARLY)(?:;INTERVAL=(\d+))?(?:;COUNT=(\d+))?$/.exec(values[0]);
  if(!m)return null;
  try{return normalizeRecurrence({frequency:m[1].toLowerCase(),interval:Number(m[2]??1),count:m[3]===undefined?null:Number(m[3])})}catch{return null}
 }
 const x=row.recurrence,p=x?.pattern,r=x?.range;
 if(!p||!r||!['noEnd','numbered'].includes(r.type))return null;
 const frequency=Object.keys(types).find(k=>types[k]===p.type);
 if(!frequency)return null;
 try{
  const result=normalizeRecurrence({frequency,interval:p.interval,count:r.type==='numbered'?r.numberOfOccurrences:null});
  const d=date(r.startDate);
  if(frequency==='weekly'&&(!Array.isArray(p.daysOfWeek)||p.daysOfWeek.length!==1||p.daysOfWeek[0]!==weekdays[d.getUTCDay()]))return null;
  if(['monthly','yearly'].includes(frequency)&&p.dayOfMonth!==d.getUTCDate()||frequency==='yearly'&&p.month!==d.getUTCMonth()+1)return null;
  return result;
 }catch{return null}
}
