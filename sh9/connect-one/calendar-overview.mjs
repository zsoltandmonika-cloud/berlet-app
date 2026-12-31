const TZ='Europe/Budapest';
const DAY=86400000;
const MONTH=/^(\d{4})-(0[1-9]|1[0-2])$/;
const DATE=/^\d{4}-\d{2}-\d{2}$/;

function validMonth(value){
 const match=typeof value==='string'?MONTH.exec(value):null;
 if(!match)throw Error('invalid_calendar_month');
 return {year:Number(match[1]),month:Number(match[2])};
}
function isoDay(date){return date.toISOString().slice(0,10)}
function localCalendarDayKey(value,timeZone=TZ){
 const date=value instanceof Date?value:new Date(value);
 if(!Number.isFinite(date.getTime()))throw Error('invalid_calendar_time');
 const parts=new Intl.DateTimeFormat('en-CA',{timeZone,year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(date);
 const get=type=>parts.find(p=>p.type===type)?.value;
 const key=get('year')+'-'+get('month')+'-'+get('day');
 if(!DATE.test(key))throw Error('invalid_calendar_time');
 return key;
}
export function calendarMonthGrid(monthKey,firstDay='mon'){
 const {year,month}=validMonth(monthKey);
 if(!['mon','sun'].includes(firstDay))throw Error('invalid_calendar_week_start');
 const first=new Date(Date.UTC(year,month-1,1));
 const offset=(first.getUTCDay()+(firstDay==='mon'?6:0))%7;
 const start=new Date(Date.UTC(year,month-1,1-offset));
 return Array.from({length:42},(_,index)=>{
  const date=new Date(start);date.setUTCDate(start.getUTCDate()+index);
  return Object.freeze({date:isoDay(date),day:date.getUTCDate(),outside:date.getUTCMonth()!==month-1});
 });
}
export function calendarMonthWindow(monthKey,firstDay='mon'){
 const grid=calendarMonthGrid(monthKey,firstDay);
 const start=Date.parse(grid[0].date+'T00:00:00.000Z')-12*60*60*1000;
 const end=Date.parse(grid[41].date+'T00:00:00.000Z')+DAY+12*60*60*1000;
 return Object.freeze({start:new Date(start).toISOString(),end:new Date(end).toISOString()});
}
export function calendarAgendaWindow(now=new Date(),days=31){
 if(!Number.isInteger(days)||days<1||days>62)throw Error('invalid_calendar_window');
 const today=localCalendarDayKey(now);
 const midnight=Date.parse(today+'T00:00:00.000Z');
 return Object.freeze({start:new Date(midnight-12*60*60*1000).toISOString(),end:new Date(midnight+(days+1)*DAY+12*60*60*1000).toISOString()});
}
export function calendarMonthLabel(monthKey,locale='hu-HU'){
 const {year,month}=validMonth(monthKey);
 return new Intl.DateTimeFormat(locale,{month:'long',year:'numeric',timeZone:TZ}).format(new Date(Date.UTC(year,month-1,15,12)));
}
export function calendarTodayMonth(now=new Date()){
 return localCalendarDayKey(now).slice(0,7);
}
export function calendarTodayKey(now=new Date()){
 return localCalendarDayKey(now);
}
export function calendarShiftMonth(monthKey,delta){
 if(!Number.isInteger(delta)||Math.abs(delta)>24)throw Error('invalid_calendar_month_shift');
 const {year,month}=validMonth(monthKey);
 const date=new Date(Date.UTC(year,month-1+delta,1));
 return date.toISOString().slice(0,7);
}
export function calendarEventDayKey(value){return localCalendarDayKey(value,TZ)}

// All-day dates are floating provider dates with exclusive end.
export function calendarEventOccursOn(event,day){
 return event.allDay===true?event.startDate<=day&&day<event.endDate:calendarEventDayKey(event.start)===day;
}
export function calendarEventAgendaDay(event,today){
 if(event.allDay===true)return event.endDate<=today?null:event.startDate<today?today:event.startDate;
 const day=calendarEventDayKey(event.start);return day>=today?day:null;
}

// Agenda loads bounded, consecutive civil-date pages. Keep the existing 31-day
// lookahead at year end; when it crosses New Year, continue through that year.
function agendaDayMs(key){
 if(typeof key!=='string'||!DATE.test(key))throw Error('invalid_calendar_window');
 const ms=Date.parse(key+'T00:00:00.000Z');
 if(!Number.isFinite(ms)||isoDay(new Date(ms))!==key)throw Error('invalid_calendar_window');
 return ms;
}
export function calendarAgendaEnd(today){
 return isoDay(new Date(agendaDayMs(today)+30*DAY)).slice(0,4)+'-12-31';
}
export function calendarAgendaPage(first,last){
 const a=agendaDayMs(first),b=agendaDayMs(last);
 if(a>b)throw Error('invalid_calendar_window');
 const days=Math.min(31,Math.round((b-a)/DAY)+1);
 const through=isoDay(new Date(a+(days-1)*DAY));
 return Object.freeze({first,through,next:through===last?null:isoDay(new Date(a+days*DAY)),window:calendarAgendaWindow(new Date(a+12*60*60*1000),days)});
}
