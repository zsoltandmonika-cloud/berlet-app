// One raw BKK acquisition; independent legacy bus and exact tram batch normalization.
import {normalizeArrivalBatch} from './smart-arrival-alert-gtfs-v1.mjs';
import {normalizeUniversalArrivalBatch} from './smart-arrival-universal-resolver-v1.mjs';
export function mixedResolver(bus,tram){
 if(!bus&&!tram)return null;
 const r=q=>q.rawRouteId==='2600'?bus?.(q):tram?.(q);
 r.supportsRoute=key=>key==='bus:260'?!!bus:['tram:17','tram:19'].includes(key)&&!!tram;
 return r;
}
export function normalizeMixed(feed,resolve,now,key){
 if(!Array.isArray(feed?.entity))return null;
 if(key==='bus:260')return normalizeArrivalBatch({header:feed.header,entity:feed.entity.filter(e=>e?.vehicle?.trip?.routeId==='2600')},resolve,now);
 if(Object.prototype.hasOwnProperty.call(feed.header||{},'incrementality')&&feed.header.incrementality!==0)return null;
 return normalizeUniversalArrivalBatch(feed,q=>['3170','3190'].includes(q.rawRouteId)?resolve(q):null,now);
}
