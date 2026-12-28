const DAY_MS=86400000;
const ZONE='Europe/Budapest';

export function localDateKey(value, timeZone=ZONE) {
  const date=value instanceof Date?value:new Date(value);
  if(!Number.isFinite(date.getTime()))throw new TypeError('invalid_calendar_date');
  const parts=new Intl.DateTimeFormat('en-CA',{timeZone,year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(date);
  const fields=Object.fromEntries(parts.filter(x=>x.type!=='literal').map(x=>[x.type,x.value]));
  return fields.year+'-'+fields.month+'-'+fields.day;
}

export function monthGrid(anchor=new Date(), firstDay='mon') {
  if(!['mon','sun'].includes(firstDay))throw new TypeError('invalid_first_day');
  const [year,month]=localDateKey(anchor).split('-').map(Number);
  const first=new Date(Date.UTC(year,month-1,1));
  const offset=firstDay==='sun'?first.getUTCDay():(first.getUTCDay()+6)%7;
  const start=Date.UTC(year,month-1,1-offset);
  return Array.from({length:42},(_,index)=>{
    const date=new Date(start+index*DAY_MS);
    return Object.freeze({
      date:date.toISOString().slice(0,10),
      day:date.getUTCDate(),
      outside:date.getUTCMonth()!==month-1
    });
  });
}

export function monthWindow(anchor=new Date(), firstDay='mon') {
  const days=monthGrid(anchor,firstDay);
  const first=Date.parse(days[0].date+'T00:00:00.000Z');
  const last=Date.parse(days[days.length-1].date+'T00:00:00.000Z');
  // Wide UTC margins keep every Budapest-local day covered across DST boundaries.
  return Object.freeze({
    start:new Date(first-18*60*60*1000).toISOString(),
    end:new Date(last+42*60*60*1000).toISOString()
  });
}

export function monthLabel(anchor=new Date(), locale='hu-HU') {
  const key=localDateKey(anchor);
  const date=new Date(key.slice(0,7)+'-01T12:00:00.000Z');
  return new Intl.DateTimeFormat(locale,{year:'numeric',month:'long',timeZone:'UTC'}).format(date);
}

export function weekdayLabels(locale='hu-HU', firstDay='mon') {
  if(!['mon','sun'].includes(firstDay))throw new TypeError('invalid_first_day');
  const sunday=Date.UTC(2026,1,1);
  const order=firstDay==='sun'?[0,1,2,3,4,5,6]:[1,2,3,4,5,6,0];
  return order.map(offset=>new Intl.DateTimeFormat(locale,{weekday:'short',timeZone:'UTC'}).format(new Date(sunday+offset*DAY_MS)));
}

export function dateLabel(dateKey, locale='hu-HU') {
  if(typeof dateKey!=='string'||!/^\\d{4}-\\d{2}-\\d{2}$/.test(dateKey))throw new TypeError('invalid_calendar_date');
  return new Intl.DateTimeFormat(locale,{weekday:'long',year:'numeric',month:'long',day:'numeric',timeZone:'UTC'}).format(new Date(dateKey+'T12:00:00.000Z'));
}
