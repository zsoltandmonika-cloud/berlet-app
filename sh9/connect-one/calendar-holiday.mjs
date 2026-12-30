// Hungarian general-work-schedule overlay, pure civil dates, no provider calls.
// Legal basis: Mt. 102 §, 2026 LXXII (effective 2026-11-14); 10/2025 NGM as amended.
// https://njt.jog.gov.hu/jogszabaly/2026-72-00-00.0
// https://njt.jog.gov.hu/jogszabaly/2025-10-20-2X
// Annual work schedule after 2026 is not verified; never invent transferred days.
const DAY=86400000;
function validDate(key){
 if(typeof key!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(key))return false;
 const t=Date.parse(key+'T00:00:00Z');
 return Number.isFinite(t)&&new Date(t).toISOString().slice(0,10)===key&&+key.slice(0,4)>=2026&&+key.slice(0,4)<=2099;
}
export function shiftHolidayDate(key,days){
 if(!validDate(key)||!Number.isInteger(days)||Math.abs(days)>366)throw Error('invalid_holiday_date');
 return new Date(Date.parse(key+'T00:00:00Z')+days*DAY).toISOString().slice(0,10);
}
// Gregorian computus.
export function easterSunday(y){
 if(!Number.isInteger(y)||y<2026||y>2099)throw Error('invalid_holiday_year');
 const a=y%19,b=Math.floor(y/100),c=y%100,d=Math.floor(b/4),e=b%4,f=Math.floor((b+8)/25),g=Math.floor((b-f+1)/3),h=(19*a+b-d-g+15)%30,i=Math.floor(c/4),k=c%4,l=(32+2*e+2*i-h-k)%7,m=Math.floor((a+11*h+22*l)/451),month=Math.floor((h+l-7*m+114)/31),day=(h+l-7*m+114)%31+1;
 return y+'-'+String(month).padStart(2,'0')+'-'+String(day).padStart(2,'0');
}
const fixed=[
 ['01-01','Újév','New Year’s Day'],['03-15','Nemzeti ünnep','National holiday'],
 ['05-01','A munka ünnepe','Labour Day'],['08-20','Államalapítás ünnepe','State Foundation Day'],
 ['10-23','Nemzeti ünnep','National holiday'],['11-01','Mindenszentek','All Saints’ Day'],
 ['12-24','Szenteste','Christmas Eve'],['12-25','Karácsony','Christmas Day'],['12-26','Karácsony másnapja','Second day of Christmas']
];
const adjusted2026=Object.freeze({'2026-01-02':'rest','2026-01-10':'work','2026-08-08':'work','2026-08-21':'rest'});
export const annualScheduleVerified=year=>year===2026;
const entry=(kind,hu,en,statutory=false)=>Object.freeze({kind,hu,en,statutory});
const cache=new Map();
function statutoryDays(y){
 if(cache.has(y))return cache.get(y);
 const days=new Map(fixed.map(([date,hu,en])=>[y+'-'+date,entry('holiday',hu,en,true)]));
 const easter=easterSunday(y);
 for(const [delta,hu,en,statutory] of [[-2,'Nagypéntek','Good Friday',true],[0,'Húsvétvasárnap','Easter Sunday',false],[1,'Húsvéthétfő','Easter Monday',true],[49,'Pünkösdvasárnap','Whit Sunday',false],[50,'Pünkösdhétfő','Whit Monday',true]]){
  days.set(shiftHolidayDate(easter,delta),entry('holiday',hu,en,statutory));
 }
 cache.set(y,days);return days;
}
function baseDay(key){
 if(!validDate(key))return null;
 const holiday=statutoryDays(+key.slice(0,4)).get(key);
 if(holiday)return holiday;
 const adjustment=adjusted2026[key];
 if(adjustment==='work')return entry('work','Áthelyezett munkanap','Transferred working day');
 if(adjustment==='rest')return entry('rest','Áthelyezett pihenőnap','Transferred rest day');
 return null;
}
function nonworking(key){
 if(!validDate(key))return false;
 const d=baseDay(key);
 if(d)return d.kind!=='work';
 const weekday=new Date(key+'T00:00:00Z').getUTCDay();
 return weekday===0||weekday===6;
}
export function hungarianHolidayDay(key){
 if(!validDate(key))return null;
 const direct=baseDay(key);
 if(direct)return direct;
 if(!nonworking(key))return null;
 // Only actual connected blocks of >=3 nonworking days containing a holiday.
 // Unknown annual transfer schedules remain unconfirmed rather than invented.
 let count=1,holiday=false;
 for(const direction of [-1,1]){
  for(let n=1;n<=10;n++){
   const k=shiftHolidayDate(key,n*direction);
   if(!nonworking(k))break;
   count++;if(baseDay(k)?.kind==='holiday')holiday=true;
  }
 }
 return count>=3&&holiday?entry('rest','Hosszú hétvége','Long weekend'):null;
}
// Private family rows are supplied by an authorized data layer, never hardcoded.
// No identity or birth year required for annual recurrence.
export function familyCelebrationsForDay(key,rows=[]){
 if(!validDate(key)||!Array.isArray(rows))return [];
 return rows.filter(r=>r&&['birthday','nameday'].includes(r.kind)&&typeof r.label==='string'&&r.label.trim()&&r.label.length<=100&&r.monthDay===key.slice(5)).map(r=>Object.freeze({kind:r.kind,hu:r.label.trim()+(r.kind==='birthday'?' · születésnap':' · névnap'),en:r.label.trim()+(r.kind==='birthday'?' · birthday':' · name day')}));
}
