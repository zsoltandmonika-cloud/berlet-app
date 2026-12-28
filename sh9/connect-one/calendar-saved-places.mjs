// Read-only projection of the existing authorized Family Guard collection.
// No local cache migration, no writes, no external geocoding in this picker.
export function projectCalendarPlaces(rows){
 if(!Array.isArray(rows)||rows.length>40)throw Error('invalid_calendar_places');
 const result=[];
 for(const r of rows){
  if(typeof r?.place_name!=='string'||!r.place_name.trim()||r.place_name.length>120||!Number.isFinite(r.latitude)||!Number.isFinite(r.longitude)||Math.abs(r.latitude)>90||Math.abs(r.longitude)>180)continue;
  const subtitle=typeof r.subtitle==='string'?r.subtitle.trim().slice(0,190):'';
  const address=[r.place_name.trim(),subtitle].filter(Boolean).join(', ').slice(0,500);
  result.push({label:typeof r.label==='string'?r.label.trim().slice(0,40):'',address});
 }
 return result;
}
