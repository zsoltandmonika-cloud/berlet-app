/* Shared SHO readback queue. No total length/time cap; transport bounds apply only to individual chunks. */
(function(root){
'use strict';
const normalize=s=>String(s??'').normalize('NFC').replace(/\s+/gu,' ').trim();
function split(text,max=260){
 if(!Number.isInteger(max)||max<16||max>260)throw Error('invalid_chunk_size');
 const all=normalize(text),out=[];let rest=all;
 while(rest.length>max){
  let n=max;if(/[\uD800-\uDBFF]/u.test(rest[n-1]))n--;
  const candidate=rest.slice(0,n);let boundary=-1;
  for(const match of candidate.matchAll(/[.!?;:]\s/gu))if(match.index+1>=n/2)boundary=match.index+1;
  if(boundary<0){const space=candidate.lastIndexOf(' ');if(space>0)boundary=space;}
  if(boundary>0)n=boundary;
  const piece=rest.slice(0,n);
  out.push({text:piece,separator:rest[n]===' '?' ':''});
  rest=rest.slice(n+(rest[n]===' '?1:0));
 }
 if(rest)out.push({text:rest,separator:''});
 return out;
}
function createQueue({generate,play,onState=()=>{},isActive=()=>true}){
 let run=0,controller=null,parts=[],index=0,phase='idle',cached=null;
 function emit(next,error=''){phase=next;onState({phase,index,total:parts.length,error});}
 function stop(){run++;controller?.abort();controller=null;cached=null;parts=[];index=0;emit('idle');}
 async function advance(){
  if(!parts.length||!isActive()||phase==='generating'||phase==='playing')return;
  const current=++run,ctrl=new AbortController();controller=ctrl;
  try{
   while(index<parts.length){
    if(current!==run||ctrl.signal.aborted||!isActive())return;
    if(!cached){emit('generating');const result=await generate(parts[index].text,ctrl.signal);if(current!==run||ctrl.signal.aborted||!isActive())return;cached=result;}
    emit('playing');await play(cached,ctrl.signal);
    if(current!==run||ctrl.signal.aborted||!isActive())return;
    cached=null;index++;
   }
   emit('complete');
  }catch(e){if(current===run&&!ctrl.signal.aborted)emit('error',String(e?.message||e));}
  finally{if(current===run)controller=null;}
 }
 function pause(){if(!['generating','playing'].includes(phase))return;run++;controller?.abort();controller=null;emit('paused');}
 function start(text){stop();parts=split(text);if(!parts.length)return;return advance();}
 return {start,pause,resume:advance,stop,state:()=>({phase,index,total:parts.length})};
}
root.SHOContinuousReadback=Object.freeze({normalize,split,createQueue});
})(typeof window==='undefined'?globalThis:window);
