// Server-side QA candidate; never import into the browser.
// The activation flags must come from trusted deployment configuration, not the request.
import {createHybridResearch,enrichMaxPayload} from './hybrid-core.mjs';
import {createGoogleResearchProviders} from './hybrid-google.mjs';
import {createSharedQuotaReservation} from './hybrid-quota-rpc.mjs';
export function createHybridServer({safeURL,privacyCheck,fetcher,apiKey,rpc,enabled=false,allConsumersMigrated=false,approvePublicTopic}){
 const research=createHybridResearch({safeURL,privacyCheck});
 const active=enabled===true&&allConsumersMigrated===true&&typeof rpc==='function'&&typeof approvePublicTopic==='function'&&typeof fetcher==='function'&&!!apiKey;
 const reserve=createSharedQuotaReservation(rpc,{enabled:active});
 return {
  remember:research.remember,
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
