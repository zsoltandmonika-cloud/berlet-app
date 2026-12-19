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

const edits=[
  [
    "import {nativeEvidence} from './hybrid-core.mjs';",
    "import {nativeEvidence} from './hybrid-core.mjs';\nimport {createMediaRelay} from './hybrid-v15-progressive.mjs';"
  ],
  [
    "  void(async()=>{\n   try{\n    const hybrid=await hybridServer.prepare(evidenceContext,payload,{signal:controller.signal});payload=hybrid.payload;const seed=hybrid.result.evidence;tick('hybrid_evidence',{state:hybrid.result.state,age_ms:hybrid.result.ageMs??null,sources:seed.text.length,images:seed.images.length});\n    if(seed.text.length){tick('evidence_ready',{count:seed.text.length});send({type:'evidence',rows:seed.text});}\n    if(seed.images.length){tick('native_images',{count:seed.images.length});send({type:'media',media:seed.images});}",
    "  void(async()=>{\n   let mediaRelay=null;\n   try{\n    const lanes=await hybridServer.startProgressive(evidenceContext,payload,{signal:controller.signal});\n    void lanes.complete.catch(()=>{});\n    mediaRelay=createMediaRelay(lanes.mediaReady,{signal:controller.signal,normalize:row=>{const image=publicURL(row?.image),source=publicURL(row?.source);return image&&source?{...row,image,source}:null},emit:(media,phase)=>{tick(phase,{count:media.length});send({type:'media',media});}});\n    const hybrid=await lanes.textReady;payload=hybrid.payload;const seed=hybrid.result.evidence;tick('hybrid_evidence',{state:hybrid.result.state,age_ms:hybrid.result.ageMs??null,sources:seed.text.length,images:seed.images.length});\n    if(seed.text.length){tick('evidence_ready',{count:seed.text.length});send({type:'evidence',rows:seed.text});}"
  ],
  [
    "policy:'hybrid_v15_test'",
    "policy:'hybrid_v15_progressive'"
  ],
  [
    "const emittedImages=new Set(seed.images.map(x=>x.image)),emittedEvidence=new Set(seed.text.map(x=>x.url))",
    "const emittedEvidence=new Set(seed.text.map(x=>x.url))"
  ],
  [
    "const media=nativeResult({output:[e.item]},true).media.filter(x=>!emittedImages.has(x.image));for(const x of media)emittedImages.add(x.image);if(media.length){tick('native_images',{count:media.length});send({type:'media',media});}",
    "mediaRelay.add(nativeResult({output:[e.item]},true).media,'native_images');"
  ],
  [
    "if(result.media.length)send({type:'media',media:result.media});let updated=spent,accounted=false;",
    "mediaRelay.add(result.media,'native_images');let updated=spent,accounted=false;"
  ],
  [
    "answer,media:result.media,sourceCount:result.sources.length",
    "answer,media:mediaRelay.snapshot(),mediaPending:data.mediaStream==='progressive-v1'&&mediaRelay.pending(),sourceCount:result.sources.length"
  ],
  [
    "hybridBuild:'v1.5-cache-pilot'",
    "hybridBuild:'v1.6-progressive-candidate'"
  ],
  [
    "estimatedCostUsd:cost===null?null:cost/1e9,accounted}});\n   }catch",
    "estimatedCostUsd:cost===null?null:cost/1e9,accounted}});\n    // The text is already final. Only negotiated optional media stays on the stream.\n    await mediaRelay.afterFinal({allowLate:data.mediaStream==='progressive-v1',abort:cancel});\n   }catch"
  ],
  [
    "finally{clearInterval(heartbeat);req.signal.removeEventListener('abort',cancel);try{s.close()}catch{}}",
    "finally{mediaRelay?.close();controller.abort();clearInterval(heartbeat);req.signal.removeEventListener('abort',cancel);try{s.close()}catch{}}"
  ]
];
export function applyV15ProgressivePatch(source){
 if(!source.includes('const hybridServer=createHybridServer({safeURL:publicURL,privacyCheck:privateText,enabled:false});'))throw Error('V15 disabled external baseline required');
 let s=source;for(const [old,replacement] of edits){if(s.split(old).length!==2)throw Error('V15 progressive patch requires exact base: '+old.slice(0,100));s=s.replace(old,replacement)}return s;
}
