// Bounded read snapshots; never interpret partial inbox/calendar data as deletions.
// No persistence, write API, delta cursor, or background scheduler in this layer.
import {accountKey,normalizeRecord} from './account-model.mjs';

export async function collectSnapshot({account,adapter,kind,window,maxPages=10,signal,mailPageSize=undefined,initialMailCursor=null,returnMailCursor=false}){
 const key=accountKey(account.profile,account.provider,account.id);
 if(key!==account.key||!['mail','calendar'].includes(kind)||!Number.isInteger(maxPages)||maxPages<1||maxPages>50)throw Error('invalid_snapshot');
 if(mailPageSize!==undefined&&(kind!=='mail'||!Number.isInteger(mailPageSize)||mailPageSize<1||mailPageSize>50))throw Error('invalid_page_size');
 if((initialMailCursor!==null||returnMailCursor===true)&&(kind!=='mail'||mailPageSize===undefined))throw Error('invalid_snapshot');
 if(initialMailCursor!==null&&(typeof initialMailCursor!=='string'||!initialMailCursor||initialMailCursor.length>20000))throw Error('invalid_snapshot_page');
 if(kind==='calendar'&&!window)throw Error('calendar_window_required');
 const call=kind==='mail'?adapter.inbox:adapter.calendar;
 if(typeof call!=='function')throw Error('invalid_adapter');
 const records=new Map(),seen=new Set(),warnings=[];
 let cursor=initialMailCursor;if(cursor!==null)seen.add(cursor);
 for(let page=0;page<maxPages;page++){
  if(signal?.aborted)throw Error('request_aborted');
  const data=await call.call(adapter,{...(kind==='calendar'?{start:window.start,end:window.end}:mailPageSize!==undefined?{pageSize:mailPageSize}:account.provider!=='gmail'?{pageSize:50}:{}),cursor,signal});
  if(signal?.aborted)throw Error('request_aborted');
  if(!data||!Array.isArray(data.rows)||!Array.isArray(data.warnings)||!(data.next===null||typeof data.next==='string'&&data.next.length>0&&data.next.length<=20000))throw Error('invalid_snapshot_page');
  for(const item of data.rows){
   const row=normalizeRecord(account,kind,item);
   records.set(row.key,row);
  }
  for(const warning of data.warnings)warnings.push({code:typeof warning?.code==='string'?warning.code:'provider_warning'});
  if(data.next===null){const paginationComplete=data.paginationComplete!==false;return {accountKey:key,kind,rows:[...records.values()],warnings,pages:page+1,paginationComplete,complete:paginationComplete&&warnings.length===0,...(returnMailCursor?{mailCursor:null}:{})};}
  if(seen.has(data.next))throw Error('pagination_cycle');
  seen.add(data.next);cursor=data.next;
 }
 return {accountKey:key,kind,rows:[...records.values()],warnings:[...warnings,{code:'page_limit'}],pages:maxPages,paginationComplete:false,complete:false,...(returnMailCursor?{mailCursor:cursor}:{})};
}
