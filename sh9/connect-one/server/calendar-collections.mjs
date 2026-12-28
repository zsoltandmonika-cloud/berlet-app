// Bounded secondary calendar directory from the authenticated provider.
// Never accept an arbitrary calendar ID without verifying its presence.
import {validCalendarCollectionId,projectCalendarCollections} from '../calendar-collection-id.mjs';
export function createCalendarCollections({account,authorize,fetcher=globalThis.fetch,now=Date.now}){
 if(!['gmail','outlook','m365'].includes(account?.provider)||typeof authorize!=='function')throw Error('invalid_calendar_collection');
 return async({signal}={})=>{
  const grant=await authorize();
  if(grant?.accountKey!==account.key||typeof grant.accessToken!=='string'||!grant.accessToken||/[\r\n]/.test(grant.accessToken)||!Number.isFinite(grant.expiresAt)||grant.expiresAt<=now()+30000)throw Error('reauthentication_required');
  const google=account.provider==='gmail',url=new URL(google?'https://www.googleapis.com/calendar/v3/users/me/calendarList':'https://graph.microsoft.com/v1.0/me/calendars');
  for(const [k,v] of Object.entries(google?{maxResults:'100',showHidden:'false',showDeleted:'false',fields:'nextPageToken,items(id,summary,summaryOverride,accessRole,primary,deleted,hidden)'}:{'$top':'100','$select':'id,name,isDefaultCalendar,canEdit,isSharedWithMe'}))url.searchParams.set(k,v);
  if(signal?.aborted)throw Error('request_aborted');
  let r;try{r=await fetcher(url.href,{method:'GET',headers:{Authorization:'Bearer '+grant.accessToken,Accept:'application/json'},cache:'no-store',redirect:'error',signal})}catch{throw Error('calendar_collection_unavailable')}
  if(!r.ok)throw Error([401,403].includes(r.status)?'provider_permission_denied':r.status===429?'provider_rate_limited':'calendar_collection_unavailable');
  let v;try{v=await r.json()}catch{throw Error('calendar_collection_unavailable')}
  const items=google?(v.items??[]):v.value;if(!Array.isArray(items))throw Error('calendar_collection_unavailable');
  const rows=[],seen=new Set();
  for(const item of items.slice(0,100)){
   if(!validCalendarCollectionId(account.provider,item?.id)||seen.has(item.id))continue;
   if(google?(item.primary===true||item.hidden===true||item.deleted===true||!['reader','writer','owner'].includes(item.accessRole)):item.isDefaultCalendar!==false||typeof item.canEdit!=='boolean')continue;
   const name=String((google?item.summaryOverride??item.summary:item.name)??'').replace(/[\x00-\x1f\x7f]/g,' ').trim().slice(0,240);
   if(!name)continue;seen.add(item.id);
   // Limit writes to owned Google calendars and unambiguously non-shared
   // Graph calendars in this release; shared calendar writes need separate UAT.
   rows.push({id:item.id,name,writable:google?item.accessRole==='owner':item.canEdit===true&&item.isSharedWithMe===false});
  }
  return projectCalendarCollections(account.provider,{rows,complete:items.length<=100&&!(google?v.nextPageToken:v['@odata.nextLink'])});
 };
}
export function requireCalendarCollection(data,id,{write=false}={}){
 const row=data?.rows?.find(x=>x.id===id);
 if(!row||write&&row.writable!==true)throw Error('calendar_collection_unavailable');
 return row;
}
