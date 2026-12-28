// Calendar quick-create time model: use wall clock + explicit IANA zone,
// never the host's implicit timezone. DST ambiguity must be resolved by user.
export const QUICK_DURATIONS=Object.freeze([15,30,45,60,90,120]);
export const DEFAULT_ZONE='Europe/Budapest';
const DATE=/^20\d{2}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
const TIME=/^([01]\d|2[0-3]):[0-5]\d$/;
function format(zone){
 try{return new Intl.DateTimeFormat('en-CA',{timeZone:zone,calendar:'gregory',numberingSystem:'latn',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'})}catch{throw Error('invalid_calendar_zone')}
}
function wallParts(ms,f){
 const p=Object.fromEntries(f.formatToParts(new Date(ms)).map(x=>[x.type,x.value]));
 return {date:p.year+'-'+p.month+'-'+p.day,time:p.hour+':'+p.minute};
}
function naive(date,time){
 if(typeof date!=='string'||!DATE.test(date)||typeof time!=='string'||!TIME.test(time))throw Error('invalid_calendar_time');
 const ms=Date.parse(date+'T'+time+':00Z');
 if(!Number.isFinite(ms)||new Date(ms).toISOString().slice(0,16)!==date+'T'+time)throw Error('invalid_calendar_time');
 return ms;
}
function asWall(ms,f){const p=wallParts(ms,f);return naive(p.date,p.time)}
export function shiftCalendarDate(date,days){
 if(!Number.isInteger(days)||Math.abs(days)>366)throw Error('invalid_calendar_time');
 const next=new Date(naive(date,'00:00')+days*86400000).toISOString().slice(0,10);
 naive(next,'00:00');return next;
}
export function calendarWallTimeCandidates(date,time,zone=DEFAULT_ZONE){
 const local=naive(date,time),f=format(zone),offsets=new Set();
 // Sample both sides of any nearby offset transition, then verify every
 // candidate with Intl round-trip; reject nonexistent wall times.
 for(let h=-36;h<=36;h+=3){
  const instant=local+h*3600000;
  try{offsets.add(asWall(instant,f)-instant)}catch{}
 }
 const matches=[];
 for(const offset of offsets){
  const ms=local-offset,p=wallParts(ms,f);
  if(p.date===date&&p.time===time)matches.push(ms);
 }
 return [...new Set(matches)].sort((a,b)=>a-b).map(ms=>new Date(ms).toISOString());
}
export function resolveCalendarWallTime(date,time,zone=DEFAULT_ZONE,choice){
 const options=calendarWallTimeCandidates(date,time,zone);
 if(!options.length)throw Error('calendar_dst_gap');
 if(options.length>1){
  if(choice==='earlier')return options[0];
  if(choice==='later')return options.at(-1);
  throw Error('calendar_dst_ambiguous');
 }
 if(choice!==undefined&&!['earlier','later'].includes(choice))throw Error('invalid_calendar_time');
 return options[0];
}
export function calendarDraftInterval({startDate,startTime,endDate,endTime,zone=DEFAULT_ZONE,allDay=false,startChoice,endChoice}){
 format(zone);
 if(allDay===true){
  const start=naive(startDate,'00:00'),end=naive(endDate,'00:00');
  if(end<=start)throw Error('invalid_calendar_interval');
  return Object.freeze({allDay:true,startDate,endDate,zone});
 }
 if(allDay!==false)throw Error('invalid_calendar_interval');
 const start=resolveCalendarWallTime(startDate,startTime,zone,startChoice),end=resolveCalendarWallTime(endDate,endTime,zone,endChoice);
 if(Date.parse(end)<=Date.parse(start))throw Error('invalid_calendar_interval');
 return Object.freeze({allDay:false,start,end,zone});
}
export function endForDuration({date,time,zone=DEFAULT_ZONE,choice,minutes}){
 if(!Number.isInteger(minutes)||minutes<1||minutes>10080)throw Error('invalid_calendar_duration');
 const start=Date.parse(resolveCalendarWallTime(date,time,zone,choice));
 const end=start+minutes*60000,p=wallParts(end,format(zone));
 const options=calendarWallTimeCandidates(p.date,p.time,zone);
 const instant=new Date(end).toISOString();
 return Object.freeze({...p,instant,...(options.length>1?{choice:options[0]===instant?'earlier':'later'}:{})});
}
export function quickCalendarDraft({now=Date.now(),selectedDate,selectedTime,zone=DEFAULT_ZONE,minutes=60}={}){
 if(!Number.isFinite(now))throw Error('invalid_calendar_time');
 const f=format(zone),today=wallParts(now,f).date;
 // Round to the next 15-minute boundary on the actual timeline, then
 // present the corresponding local wall clock. For a selected future day
 // preserve the same suggested time, not an arbitrary provider timezone.
 const rounded=(Math.floor(now/900000)+1)*900000,defaultWall=wallParts(rounded,f);
 const date=selectedDate??defaultWall.date,time=selectedTime??defaultWall.time;
 const options=calendarWallTimeCandidates(date,time,zone);
 if(!options.length)throw Error('calendar_dst_gap');
 let choice;
 if(options.length>1){
  if(selectedDate!==undefined||selectedTime!==undefined)throw Error('calendar_dst_ambiguous');
  choice=options[0]===new Date(rounded).toISOString()?'earlier':'later';
 }
 const end=endForDuration({date,time,zone,choice,minutes});
 return Object.freeze({today,startDate:date,startTime:time,endDate:end.date,endTime:end.time,zone,allDay:false,minutes,...(choice?{startChoice:choice}:{}),...(end.choice?{endChoice:end.choice}:{})});
}
