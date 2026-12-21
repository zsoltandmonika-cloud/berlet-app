// Isolated V15 SSE integration candidate. No provider credentials or activation.
export function createMediaRelay(mediaReady,{signal,normalize,emit}){
 const rows=new Map();let pending=true,closed=false;
 function add(input,phase='hybrid_media_ready'){
  if(closed||signal?.aborted)return [];
  const fresh=[];
  for(const raw of Array.isArray(input)?input:[]){
   let row;try{row=normalize(raw)}catch{continue}
   if(row&&!rows.has(row.image)){rows.set(row.image,row);fresh.push(row)}
  }
  if(fresh.length)emit(fresh,phase);
  return fresh;
 }
 const done=Promise.resolve(mediaReady).then(input=>{
  pending=false;add(input);
 },()=>{pending=false}).catch(()=>{pending=false});
 async function afterFinal({allowLate=false,abort,deadlineMs=15000}={}){
  if(!allowLate||!pending||closed||signal?.aborted)return;
  // Resource cleanup after final text delivery, not a reasoning/search limit.
  let timer,onAbort;
  try{
   await Promise.race([done,new Promise(resolve=>{
    onAbort=resolve;signal?.addEventListener('abort',onAbort,{once:true});
    timer=setTimeout(resolve,deadlineMs);
    if(signal?.aborted)resolve();
   })]);
  }finally{clearTimeout(timer);signal?.removeEventListener('abort',onAbort)}
  if(pending){closed=true;abort?.()}
 }
 return {add,snapshot:()=>[...rows.values()],pending:()=>pending&&!closed,afterFinal,close:()=>{closed=true}};
}

