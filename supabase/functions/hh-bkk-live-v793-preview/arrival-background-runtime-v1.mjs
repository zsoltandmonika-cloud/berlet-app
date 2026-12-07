import {loadTramResolver} from './arrival-tram-shadow-v1.mjs';
import {mixedResolver,normalizeMixed} from './arrival-mixed-resolver-v1.mjs';
// Pilot-only, authenticated server scheduler entry. No public activation or send API.
import {runArrivalTick,MAX_ACTIVE} from './smart-arrival-background-tick-v1.mjs';
import {createArrivalDeliveryAdapters} from './smart-arrival-delivery-adapters-v1.mjs';
import {createPilotResolver} from './smart-arrival-alert-pilot-resolver-v1.mjs';

export async function authorizedScheduler(request,secret){
 if(request.method!=='POST'||typeof secret!=='string'||secret.length<32||secret.length>256)return false;
 const supplied=request.headers.get('authorization')?.match(/^Bearer (\S+)$/)?.[1];
 if(!supplied||supplied.length<32||supplied.length>256)return false;
 const digest=s=>crypto.subtle.digest('SHA-256',new TextEncoder().encode(s));
 const [a,b]=await Promise.all([digest(secret),digest(supplied)]);
 const x=new Uint8Array(a),y=new Uint8Array(b);let difference=0;
 for(let i=0;i<x.length;i++)difference|=x[i]^y[i];
 return difference===0;
}
const BASE='https://raw.githubusercontent.com/zsoltandmonika-cloud/berlet-app/main/healthhub/guardian/';
let cached=null;
export async function loadArrivalResolver(now,loadStatic){
 if(cached&&now>=cached.at&&now-cached.at<300000&&now<cached.expires)return cached.resolve;
 const docs=await loadStatic();
 if(!Array.isArray(docs)||docs.length!==3)return null;
 const resolve=createPilotResolver(...docs,now);
 if(!resolve)return null;
 const expires=Math.min(...docs.map(d=>Date.parse(d.generatedAt)+36*3600000));
 if(!Number.isFinite(expires)||expires<=now)return null;
 cached={at:now,expires,resolve};return resolve;
}
export async function fetchArrivalNetwork(){
 const res=await fetch(BASE+'bkk-network-v806.json',{signal:AbortSignal.timeout(8000),headers:{Accept:'application/json'}});
 if(!res.ok)return null;
 const bytes=await res.arrayBuffer();if(!bytes.byteLength||bytes.byteLength>8000000)return null;
 const doc=JSON.parse(new TextDecoder().decode(bytes));
 if(!Array.isArray(doc.routes))return null;
 return {...doc,routes:doc.routes.filter(r=>r.id==='260'&&r.mode==='bus')};
}
export async function runServerArrivalTick({admin,webpush,loadStatic,acquire,clock=Date.now}){
 const now=clock();
 const listActive=async time=>{
  const stamp=new Date(time).toISOString();
  const {data,error}=await admin.from('sho_arrival_activations_v1')
   .select('id,user_id,profile_key,device_id,route_key,direction_id,stop_id,trigger_kind,armed_at,expires_at,state,watch_rule_id')
   .eq('state','armed').lte('armed_at',stamp).gt('expires_at',stamp).limit(MAX_ACTIVE+1);
  if(error)throw Error('arrival activation lookup failed');
  return data;
 };
 const diagnostics=[];
 const result=await runArrivalTick({now,listActive,loadResolver:async(t,rules)=>{const [bus,tram]=await Promise.all([rules.some(a=>a.routeKey==='bus:260')?loadArrivalResolver(t,loadStatic).catch(()=>null):null,rules.some(a=>a.routeKey.startsWith('tram:'))?loadTramResolver(t).catch(()=>null):null]);return mixedResolver(bus,tram)},normalize:normalizeMixed,acquire,exchangeBusSnapshot:async batch=>{
  const {data,error}=await admin.rpc('sho_arrival_exchange_bus_snapshot_v10',{p_generated_ms:batch.generatedMs,p_observations:batch.observations});
  if(error)throw Error('arrival snapshot unavailable');return data;
 },delivery:createArrivalDeliveryAdapters(admin,webpush,clock),clock,audit:d=>diagnostics.push(d)});
 return {...result,diagnostics};
}
