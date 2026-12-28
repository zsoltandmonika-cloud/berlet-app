// Strict provider calendar identifiers, never caller supplied URLs.
// Primary remains on the original API path; secondary is always explicit.
export function validCalendarCollectionId(provider,id){
 if(typeof id!=='string'||id.length<1||id.length>512||['.','..','primary'].includes(id))return false;
 return provider==='gmail'?/^[A-Za-z0-9_@.+#=%-]+$/.test(id):['outlook','m365'].includes(provider)&&/^[A-Za-z0-9_+=-]+$/.test(id);
}
export function calendarCollectionBase(provider,id,write=false){
 if(!validCalendarCollectionId(provider,id))throw Error('invalid_calendar_collection');
 return provider==='gmail'?'https://www.googleapis.com/calendar/v3/calendars/'+encodeURIComponent(id)+'/events':'https://graph.microsoft.com/v1.0/me/calendars/'+encodeURIComponent(id)+(write?'/events':'/calendarView');
}
export function projectCalendarCollections(provider,data){
 if(typeof data?.complete!=='boolean'||!Array.isArray(data.rows)||data.rows.length>100)throw Error('invalid_calendar_collection');
 const seen=new Set(),rows=[];
 for(const r of data.rows){
  if(!validCalendarCollectionId(provider,r?.id)||typeof r.name!=='string'||!r.name.trim()||r.name.length>240||/[\x00-\x1f\x7f]/.test(r.name)||typeof r.writable!=='boolean'||seen.has(r.id))throw Error('invalid_calendar_collection');
  seen.add(r.id);rows.push({id:r.id,name:r.name,writable:r.writable});
 }
 return {rows,complete:data.complete};
}
