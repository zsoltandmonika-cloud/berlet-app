// Candidate patch for the current server source. Apply only in an isolated test bundle.
// The original auth, cost accounting, native search and model settings remain unchanged.
// The optional external provider boundary is deliberately disabled in this candidate.
// Enable only after shared quota reservation and the public-topic consent path are verified.
export function applyHybridPatch(source){
 let s=source;
 const edit=(old,replacement)=>{
  if(s.split(old).length!==2)throw Error('Hybrid patch requires exact base: '+old.slice(0,100));
  s=s.replace(old,replacement);
 };
 s="import {createHybridResearch,enrichMaxPayload,nativeEvidence} from './hybrid-core.mjs';\n"+s;
 edit("function payloadFor(question,history,style,assistant,privateMode){",
 "const hybridResearch=createHybridResearch({safeURL:publicURL,privacyCheck:privateText});\nfunction payloadFor(question,history,style,assistant,privateMode){");
 edit("function nativeResult(out,allowMedia){","function nativeResult(out,allowMedia,seed=null){");
 edit(" for(const item of out.output||[]){\n  if(item.type==='web_search_call'){",
 " if(allowMedia&&seed){for(const row of seed.text||[])add(row.url,row.title);for(const row of seed.images||[])if(publicURL(row.image)&&publicURL(row.source))images.set(row.image,row);}\n for(const item of out.output||[]){\n  if(item.type==='web_search_call'){");
 edit(" const assistant=data.assistant==='lilli'?'lilli':'lena',payload=payloadFor(question,history,style,assistant,privateMode);",
 " const assistant=data.assistant==='lilli'?'lilli':'lena';let payload=payloadFor(question,history,style,assistant,privateMode);\n const evidenceContext={scope:JSON.stringify([owner,profile]),question,history,privateMode};");
 edit("    tick('api_request',{policy:'evidence_first_v1',",
 "    const hybrid=await hybridResearch.collect(evidenceContext,{signal:controller.signal});\n    const seed=hybrid.evidence;tick('hybrid_evidence',{state:hybrid.state,age_ms:hybrid.ageMs??null,sources:seed.text.length,images:seed.images.length});\n    if(seed.text.length){tick('evidence_ready',{count:seed.text.length});send({type:'evidence',rows:seed.text});}\n    if(seed.images.length){tick('native_images',{count:seed.images.length});send({type:'media',media:seed.images});}\n    payload=enrichMaxPayload(payload,seed,hybrid.ageMs??0);\n    tick('api_request',{policy:'hybrid_evidence_v1',");
 edit("const emittedImages=new Set(),emittedEvidence=new Set(),webStates=new Set(),firstEvents=new Set();",
 "const emittedImages=new Set(seed.images.map(x=>x.image)),emittedEvidence=new Set(seed.text.map(x=>x.url)),webStates=new Set(),firstEvents=new Set();");
 edit("const result=nativeResult(out,!privateMode),cost=costNano(out,payload.model);",
 "const result=nativeResult(out,!privateMode,seed),cost=costNano(out,payload.model);if(out.status==='completed'&&!privateMode)hybridResearch.remember(evidenceContext,nativeEvidence(out,publicURL));");
 return s;
}
