// Read-only live transport for v0.15. Never overwrite the frozen source file.
import {readFileSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
import {mediaIntent} from './adaptive-policy.mjs';

export function observeMediaJobs(snapshot,publish,multiple=false){
 const seen=new Set();
 let closed=false;
 function poll(){
  if(closed)return;
  try{
   for(const [key,job] of snapshot()){
    if(seen.has(key))continue;
    seen.add(key);
    Promise.resolve(job).then(row=>{
     if(closed)return;
     for(const image of (multiple?row?.images||[]:(row?.images||[]).slice(0,1))){
      const data=image?.data;
      if(typeof data!=='string')continue;
      const match=/^data:(image\/(?:jpeg|png|webp|avif|gif));base64,([A-Za-z0-9+/=]+)$/.exec(data);
      if(!match||typeof row.url!=='string')continue;
      publish({source:row.url,label:String(row.title||row.url),mime:match[1],base64:match[2]});
     }
    }).catch(()=>{});
   }
  }catch{}
 }
 return {poll,close(){closed=true}};
}

export async function openObservedMedia(devkit,send,question=''){
 const adaptive=process.env.SHO_NATIVE_MEDIA_MODE!=='legacy';
 const file=join(devkit,'sho-native-media-v015.mjs');
 let media,enabled=false;
 if(adaptive){media=await import('./media-adaptive.mjs');enabled=typeof media.__shoLiveJobs==='function';}
 else try{
  const source=readFileSync(file,'utf8');
  if(!/const jobs\s*=\s*new Map\(\)/.test(source)||!source.includes('jobs.set(s.url,task)')||!source.includes('export async function finish(')||source.includes('__shoLiveJobs'))throw Error('Observer baseline mismatch');
  // Same original code in the request's isolated temporary directory, plus a read-only accessor.
  // v0.15 has only node: imports; refuse an unexpected dependency layout.
  for(const m of source.matchAll(/^\s*import\s+.*?\s+from\s+['"]([^'"]+)['"]/gm))if(!m[1].startsWith('node:'))throw Error('Observer dependency mismatch');
  const copy=join(process.cwd(),'sho-native-media-observed.mjs');
  writeFileSync(copy,source+'\nexport function __shoLiveJobs(){return Array.from(jobs.entries())}\n',{flag:'wx'});
  media=await import(pathToFileURL(copy).href);
  enabled=typeof media.__shoLiveJobs==='function';
 }catch{media=await import(pathToFileURL(file).href)}
 let seq=0;const seenImages=new Set();
 const publish=row=>{
  const filename='sho-live-'+(++seq)+'.bin';
  const bytes=Buffer.from(row.base64,'base64');
  if(!bytes.length||bytes.length>8388608)return;
  const key=row.source+'|'+createHash('sha256').update(bytes).digest('hex');if(seenImages.has(key))return;seenImages.add(key);
  writeFileSync(join(process.cwd(),filename),bytes,{flag:'wx'});
  send({type:'media_ready',source:row.source,label:row.label,mime:row.mime,filename});
 };
 if(adaptive)media.configureAdaptiveMedia(mediaIntent(question),row=>{for(const image of row.images||[]){const match=/^data:(image\/(?:jpeg|png|webp|avif|gif));base64,([A-Za-z0-9+/=]+)$/.exec(image.data||'');if(match)publish({source:row.url,label:String(row.title||row.url),mime:match[1],base64:match[2]})}});
 const observer=observeMediaJobs(()=>enabled?media.__shoLiveJobs():[],publish,adaptive);
 const mediaVersion=adaptive?'v0.16':'v0.15';
 send({type:'media_observer',enabled,mediaVersion});
 return {media,observer,mediaVersion};
}
