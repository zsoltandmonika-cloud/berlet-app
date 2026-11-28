/* Mónika's preferred family corridor. Official scheduled BKK data only.
 * Independent 4/6 supplement; no GPS, private addresses or paid routing.
 */
import {active,validate,wallEpoch} from "../../../sh9/smart-travel/lena-native/bkk/bkk-gtfs-core-v1105.mjs";
const ROOT=new URL("../../../sh9/smart-travel/lena-native/bkk/data/",import.meta.url);
const FILE="bkk-family-46-v1.json",MANIFEST="bkk-family-46-manifest-v1.json",MAX=4*1024*1024;
const SOURCE="BKK Zrt., CC BY 4.0",MIN=60000;
const RING_LINES=["4","6","4-6"];
const validRing=routes=>Array.isArray(routes)&&routes.length>0&&routes.length<=3&&new Set(routes).size===routes.length&&routes.every(r=>RING_LINES.includes(r));
const clean=s=>String(s||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^\p{L}\p{N}]+/gu," ").trim();
const shift=(day,n)=>{const d=new Date(day+"T12:00:00Z");d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10)};
const HOME="Citronella utca",BECSI="Bécsi út / Vörösvári út",MARGIT="Margit híd, budai hídfő H",BORAROS="Boráros tér H";
function familyDirection(item){
 if(item?.profile!=="monika"||item.multiLegDraft!==true)return null;
 return item.id==="family-home-to-david-anna"?"out":item.id==="family-david-anna-to-home"?"back":null;
}
let cache=null,pending=null;
async function readFamily46({now=Date.now(),fetcher=fetch}={}){
 if(cache&&now-cache.at<3600000&&validate(cache.data,now))return cache;
 if(pending)return pending;
 pending=(async()=>{
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),18000);
  try{
   const get=async(name,max)=>{const r=await fetcher(new URL(name,ROOT).href,{cache:"no-cache",signal:controller.signal});if(!r.ok)throw Error("family_feed_unavailable");const length=Number(r.headers?.get?.("content-length")||0);if(length>max)throw Error("family_feed_invalid");const b=await r.arrayBuffer();if(b.byteLength>max)throw Error("family_feed_invalid");return b};
   const m=JSON.parse(new TextDecoder().decode(await get(MANIFEST,16000)));
   if(m.schema!=="sh9.bkk.family46/1"||m.filename!==FILE||m.source!==SOURCE||m.license!=="CC-BY-4.0"||m.live!==false||!validRing(m.routes)||!/^([a-f0-9]{64})$/.test(m.sha256)||!Number.isInteger(m.bytes)||m.bytes<=0||m.bytes>MAX||!Number.isFinite(Date.parse(m.validatedAt))||Date.parse(m.validatedAt)>now+60000||now-Date.parse(m.validatedAt)>36*3600000)throw Error("family_feed_invalid");
   const bytes=await get(FILE,MAX);
   const hex=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",bytes)),x=>x.toString(16).padStart(2,"0")).join("");
   if(bytes.byteLength!==m.bytes||hex!==m.sha256)throw Error("family_feed_invalid");
   const data=JSON.parse(new TextDecoder().decode(bytes));
   if(!validate(data,now)||!validRing(data.routes)||data.routes.join(",")!==m.routes.join(",")||data.generatedAt!==m.generatedAt||data.feedStart!==m.feedStart||data.feedEnd!==m.feedEnd)throw Error("family_feed_invalid");
   cache={data,manifest:m,at:now};return cache;
  }finally{clearTimeout(timer)}
 })();
 try{return await pending}finally{pending=null}
}
function rides(data,date,lines,mode,from,to,epoch){
 const first=clean(from),last=clean(to),allowed=new Set(lines),rows=[],seen=new Set();
 const start=epoch(date,0),end=epoch(shift(date,1),0);
 for(const [line,service,head,events,vehicle] of data.trips){
  if(!allowed.has(line)||vehicle!==mode)continue;
  const i=events.findIndex(e=>clean(data.stops[e[0]]?.[0])===first);
  if(i<0)continue;
  const j=events.findIndex((e,k)=>k>i&&clean(data.stops[e[0]]?.[0])===last);
  if(j<0)continue;
  for(const day of [shift(date,-1),date,shift(date,1)]){
   if(!active(data.services[service],day))continue;
   const depart=epoch(day,events[i][2]),arrive=epoch(day,events[j][1]);
   if(depart<start-3*3600000||depart>=end+3*3600000||arrive<=depart||arrive-depart>3*3600000)continue;
   const key=[line,depart,arrive,events[i][0],events[j][0]].join("|");
   if(seen.has(key))continue;seen.add(key);
   rows.push({line,mode,head,from,to,depart,arrive,board:data.stops[events[i][0]],alight:data.stops[events[j][0]],stopId:events[i][0]});
  }
 }
 return rows.sort((a,b)=>a.depart-b.depart||a.arrive-b.arrive);
}
function connect(a,b,item){
 if(b.depart<a.arrive||b.depart-a.arrive>35*MIN)return false;
 const rad=Math.PI/180,dy=(b.board[1]-a.alight[1])*rad,dx=(b.board[2]-a.alight[2])*rad;
 const h=Math.sin(dy/2)**2+Math.cos(a.alight[1]*rad)*Math.cos(b.board[1]*rad)*Math.sin(dx/2)**2;
 const meters=6371000*2*Math.asin(Math.min(1,Math.sqrt(h)));
 const bound=(v,lo,hi,d)=>Number.isInteger(v)&&v>=lo&&v<=hi?v:d;
 if(meters>bound(item.maxTransferMeters,40,600,350))return false;
 const walk=Math.max(bound(item.transferWalkMin,0,20,2),Math.ceil(meters*1.4/65));
 const wait=(b.depart-a.arrive)/MIN-walk;
 return wait>=bound(item.transferSafetyMin,0,10,2)&&wait<=bound(item.maxWaitMin,1,10,8);
}
function familyConnections(main,extra,date,item,now=Date.now()){
 const dir=familyDirection(item);
 if(!dir||!validate(main,now)||!validate(extra,now)||date<main.feedStart||date>main.feedEnd||date<extra.feedStart||date>extra.feedEnd||!["260","17","19"].every(x=>main.routes.includes(x))||!validRing(extra.routes))throw Error("family_feed_invalid");
 const times=new Map(),epoch=(d,s)=>{const k=d+"|"+s;if(!times.has(k))times.set(k,wallEpoch(d,Math.floor(s/60))+(s%60)*1000);return times.get(k)};
 const out=dir==="out",start=epoch(date,0),end=epoch(shift(date,1),0);
 const bus=rides(main,date,["260"],"bus",out?HOME:BECSI,out?BECSI:HOME,epoch);
 const quay=rides(main,date,["17","19"],"tram",out?BECSI:MARGIT,out?MARGIT:BECSI,epoch);
 const ring=rides(extra,date,RING_LINES,"tram",out?MARGIT:BORAROS,out?BORAROS:MARGIT,epoch);
 const bound=(v,lo,hi,d)=>Number.isInteger(v)&&v>=lo&&v<=hi?v:d;
 const walk=bound(item.originWalkMin,0,30,10),safety=bound(item.originSafetyMin,0,10,2),dest=bound(item.destinationWalkMin,0,30,10);
 const rows=[];
 for(const b of bus){
  if(b.depart<start||b.depart>=end)continue;
  let best=null;
  for(const q of quay){
   if(out?!connect(b,q,item):!connect(q,b,item))continue;
   for(const r of ring){
    if(out?!connect(q,r,item):!connect(r,q,item))continue;
    const legs=out?[b,q,r]:[r,q,b],leaveMs=legs[0].depart-(walk+safety)*MIN,arrivalMs=legs[2].arrive+dest*MIN;
    const candidate={legs,leaveMs,arrivalMs,busDepartMs:b.depart};
    if(!best||(out?candidate.arrivalMs<best.arrivalMs:candidate.leaveMs>best.leaveMs))best=candidate;
   }
  }
  if(best&&best.leaveMs>=start&&best.leaveMs<end)rows.push(best);
 }
 rows.sort((a,b)=>a.leaveMs-b.leaveMs);
 return {date,rows,direction:dir,source:SOURCE,live:false};
}
export {familyDirection,readFamily46,familyConnections};
