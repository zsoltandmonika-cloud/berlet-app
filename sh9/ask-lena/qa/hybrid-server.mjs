// Server-side QA candidate; never import into the browser.
// The activation flags must come from trusted deployment configuration, not the request.
import {createHybridResearch,enrichMaxPayload,normalizeEvidence,mergeEvidence} from './hybrid-core.mjs';
import {createGoogleResearchProviders} from './hybrid-google.mjs';
import {createSharedQuotaReservation} from './hybrid-quota-rpc.mjs';

// A provider can fail or hang without holding the other stream hostage.
// Cancellation resolves the lane without leaving unhandled rejections.
function settleLane(provider,topic,signal,safeURL){
 const empty=()=>({ok:false,evidence:{text:[],images:[]}});
 if(typeof provider!=='function'||signal?.aborted)return Promise.resolve(empty());
 return new Promise(resolve=>{
  let settled=false;
  const finish=value=>{if(settled)return;settled=true;signal?.removeEventListener('abort',cancel);resolve(value)};
  const cancel=()=>finish(empty());
  signal?.addEventListener('abort',cancel,{once:true});
  if(signal?.aborted){cancel();return}
  Promise.resolve().then(()=>signal?.aborted?null:provider(topic,{signal})).then(value=>{
   if(signal?.aborted||!value){cancel();return}
   try{finish({ok:true,evidence:normalizeEvidence(value,safeURL)})}catch{cancel()}
  },cancel);
 });
}

export function createHybridServer({safeURL,privacyCheck,fetcher,apiKey,rpc,enabled=false,allConsumersMigrated=false,approvePublicTopic}){
 const research=createHybridResearch({safeURL,privacyCheck});
 const active=enabled===true&&allConsumersMigrated===true&&typeof rpc==='function'&&typeof approvePublicTopic==='function'&&typeof fetcher==='function'&&!!apiKey;
 const reserve=createSharedQuotaReservation(rpc,{enabled:active});
 return {
  remember:research.remember,
  // Explicit opt-in API for the future edge SSE integration. No change to
  // legacy prepare() semantics. The caller must track both lanes and cancellation.
  async startProgressive(context,payload,{publicTopic,signal}={}){
   const initial=await research.collect(context,{signal});
   const immediate=result=>({
    // Cached media is already delivered by mediaReady; do not make the text model consume it again.
    textReady:Promise.resolve({result,payload:enrichMaxPayload(payload,{text:result.evidence.text,images:[]},result.ageMs??0)}),
    mediaReady:Promise.resolve(result.evidence.images),
    complete:Promise.resolve(result)
   });
   if(initial.state!=='miss')return immediate(initial);
   if(!active||signal?.aborted||context.privateMode!==false||!Array.isArray(context.history)||context.history.length||typeof context.scope!=='string'||!context.scope||typeof context.question!=='string'||privacyCheck(context.question)||typeof publicTopic!=='string'||!publicTopic.trim()||privacyCheck(publicTopic))return immediate(initial);
   let approved=false;
   try{approved=(await approvePublicTopic(publicTopic,context))===true}catch{}
   if(!approved||signal?.aborted)return immediate(initial);
   const [web,images]=createGoogleResearchProviders({fetcher,apiKey,reserveFreeSearches:reserve,safeURL});
   const webLane=settleLane(web,publicTopic,signal,safeURL);
   const imageLane=settleLane(images,publicTopic,signal,safeURL);
   const textReady=webLane.then(({evidence})=>{
    const seed={text:evidence.text,images:[]};
    const result={state:seed.text.length?'prefetched':'miss',evidence:seed};
    return {result,payload:enrichMaxPayload(payload,seed)};
   });
   const mediaReady=imageLane.then(({evidence})=>evidence.images);
   // This promise is only for full-media accounting/cache completion.
   // It must never be awaited before starting text generation.
   const complete=Promise.all([webLane,imageLane]).then(([w,m])=>{
    const evidence=mergeEvidence(w.evidence,m.evidence,safeURL);
    if(!signal?.aborted&&w.ok&&m.ok&&evidence.text.length&&evidence.images.length)research.remember(context,evidence);
    return {state:evidence.text.length||evidence.images.length?'prefetched':'miss',evidence};
   });
   return {textReady,mediaReady,complete};
  },
  async prepare(context,payload,{publicTopic,signal}={}){
   let providers=[],topic=null;
   // The caller must pass authenticated scope and independently approved public topic.
   // Private conversations and history never invoke the approval callback or provider.
   if(active&&!signal?.aborted&&context.privateMode===false&&Array.isArray(context.history)&&!context.history.length&&typeof context.scope==='string'&&context.scope&&typeof context.question==='string'&&!privacyCheck(context.question)&&typeof publicTopic==='string'&&publicTopic.trim()&&!privacyCheck(publicTopic)){
    let approved=false;
    try{approved=(await approvePublicTopic(publicTopic,context))===true}catch{}
    if(approved&&!signal?.aborted){topic=publicTopic;providers=createGoogleResearchProviders({fetcher,apiKey,reserveFreeSearches:reserve,safeURL});}
   }
   const result=await research.collect(context,{providers,publicTopic:topic,signal});
   return {result,payload:enrichMaxPayload(payload,result.evidence,result.ageMs??0)};
  }
 };
}
