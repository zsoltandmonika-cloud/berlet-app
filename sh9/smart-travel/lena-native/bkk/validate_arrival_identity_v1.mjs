// Candidate-only static gate; no RT fetch, no live scheduler, no push.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {buildArrivalIndex,createUniversalArrivalResolver} from '../../../../supabase/functions/hh-bkk-live-v793-preview/smart-arrival-universal-resolver-v1.mjs';
const [rawFile,outDir]=process.argv.slice(2);
if(!rawFile||!outDir||fs.statSync(rawFile).size>128*1024*1024)throw Error('bounded raw input required');
const raw=JSON.parse(fs.readFileSync(rawFile,'utf8'));
if(!/^[a-f0-9]{64}$/.test(raw.sourceSha256)||JSON.stringify(raw.keys)!=='["tram:17","tram:19"]')throw Error('unexpected input');
const now=Date.now(),docs=raw.keys.map(key=>buildArrivalIndex({...raw,key}));
const resolve=createUniversalArrivalResolver({catalog:raw.catalog,indexes:docs,now});
if(!resolve)throw Error('resolver rejected official indexes');
const report={schema:'sho.arrival.candidate-manifest/1',source:'BKK Zrt., CC BY 4.0',sourceSha256:raw.sourceSha256,generatedAt:raw.generatedAt,live:false,files:[]};
const iso=new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Budapest',year:'numeric',month:'2-digit',day:'2-digit'});
const localDate=t=>{const p=Object.fromEntries(iso.formatToParts(t).map(x=>[x.type,x.value]));return p.year+'-'+p.month+'-'+p.day};
const day=localDate(now),activeDate=day.replaceAll('-','');
const noon=Date.parse(day+'T12:00:00Z'),epoch=[60,120].map(m=>noon-m*60000).find(t=>new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/Budapest',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(t)==='12:00')-43200000;
if(!Number.isFinite(epoch))throw Error('service date conversion');
function active(s){const [id,start,end,days,exceptions]=s;const ex=exceptions.find(x=>x[0]===day);return ex?ex[1]:!!start&&day>=start&&day<=end&&days[(new Date(day+'T12:00:00Z').getUTCDay()+6)%7]===1}
function time(s){return [Math.floor(s/3600),Math.floor(s/60)%60,s%60].map(x=>String(x).padStart(2,'0')).join(':')}
const outputs=[];
for(const doc of docs){
 const serviceMap=new Map(doc.services.map(s=>[s[0],s])),directions=[0,0],activeDirections=[0,0],uniqueStops=new Set();let checks=0;
 for(const [id,rawId,dir,service,first,last,stops] of doc.trips){
  directions[dir]++;
  for(const [seq,stop] of stops)uniqueStops.add(stop);
  if(!active(serviceMap.get(service)))continue;
  activeDirections[dir]++;
  const [seq,stop]=stops[Math.floor(stops.length/2)];
  const q={tripId:id,rawRouteId:rawId,directionId:dir,startDate:activeDate,startTime:time(first),stopSequence:seq,rawStopId:stop,observedMs:epoch+first*1000};
  const match=resolve(q);
  if(match?.routeKey!==doc.key||match?.directionId!==dir||match?.stopId!==stop||resolve({...q,directionId:1-dir})||resolve({...q,stopSequence:-1}))throw Error('static identity validation failed');
  checks++;
 }
 if(directions.some(x=>x===0)||activeDirections.some(x=>x===0))throw Error('missing active direction: '+doc.key);
 const data=Buffer.from(JSON.stringify(doc));if(data.length>16*1024*1024)throw Error('shard size limit');
 const name=doc.key.replace(':','-')+'.json';
 report.files.push({key:doc.key,name,sha256:crypto.createHash('sha256').update(data).digest('hex'),bytes:data.length,...doc.coverage,directions,activeDirections,uniqueStops:uniqueStops.size,checks});
 outputs.push([name,data]);
}
fs.mkdirSync(outDir,{recursive:true});
for(const [name,data] of outputs)fs.writeFileSync(path.join(outDir,name),data);
fs.writeFileSync(path.join(outDir,'manifest.json'),JSON.stringify(report,null,2));
console.log(JSON.stringify(report,null,2));
