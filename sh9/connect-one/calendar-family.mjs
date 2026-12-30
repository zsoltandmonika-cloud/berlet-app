// Shared family calendar projection. No private records in source or local storage.
export const FAMILY_TABLE='sho_connect_one_family_dates_v1';
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function familyDateInput(raw){
 const kind=raw?.kind,label=typeof raw?.label==='string'?raw.label.trim():'',monthDay=raw?.monthDay;
 if(!['birthday','nameday'].includes(kind)||!label||label.length>100||typeof monthDay!=='string'||!/^\d{2}-\d{2}$/.test(monthDay))throw Error('invalid_family_date');
 const d=new Date('2000-'+monthDay+'T00:00:00Z');
 if(!Number.isFinite(d.getTime())||d.toISOString().slice(5,10)!==monthDay)throw Error('invalid_family_date');
 return {kind,label,monthDay};
}
export function projectFamilyDates(rows,owner){
 if(!UUID.test(owner)||!Array.isArray(rows)||rows.length>200)throw Error('family_dates_unavailable');
 return rows.map(raw=>{
  if(raw?.owner_user_id!==owner||!UUID.test(raw.id))throw Error('family_dates_unavailable');
  return {...familyDateInput({kind:raw.kind,label:raw.label,monthDay:raw.month_day}),id:raw.id};
 }).sort((a,b)=>a.monthDay.localeCompare(b.monthDay)||a.kind.localeCompare(b.kind)||a.label.localeCompare(b.label));
}
export function familyDateMatches(a,b){return a.kind===b.kind&&a.label===b.label&&a.monthDay===b.monthDay}
