// Rates: OpenAI Standard text USD / 1M tokens, 2026-12-21.
// All monetary arithmetic is in nano-USD, not display-rounded USD.
export const MODES=Object.freeze(['auto','eco','balanced','pro','max']);
export const MODELS=Object.freeze({
 eco:'gpt-6-luna',balanced:'gpt-6.1-terra',pro:'gpt-6.2-sol',max:'gpt-6.3-astra'
});
const RATES=Object.freeze({
 'gpt-6-luna':[100,500,200,750],
 'gpt-6.1-terra':[1000,5000,2000,7500],
 'gpt-6.2-sol':[2000,10000,4000,15000],
 'gpt-6.3-astra':[8000,40000,16000,60000]
});
export const PILOT_CAP=500_000_000;
export const LEDGER_CEILING=4_500_000_000;
export const WEB_MODEL=MODELS.eco;
export const WEB_RESERVE=450_000_000;
const LIMITS=Object.freeze({eco:6000,balanced:8000,pro:16000,max:32000});
const fold=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
export function selectMode(mode,question,route={}){
 if(!MODES.includes(mode))throw Error('INVALID_MODE');
 if(mode==='auto'){
  const q=fold(question);
  // Old route.complex is also true for almost all substantive questions.
  // Never use it by itself as a reason to spend on a stronger model.
  if(/\b(?:architektura|architecture|optimalizalas|biztonsagi audit|hibakereses|debug|rendszerterv|strategiai elemzes|komplex it)\b/.test(q))mode='pro';
  else if(route.overview||route.product||route.deepResearch||/\b(?:hasonlitsd|hasonlitas|osszehasonlitas|elemezd|elemzes|reszletes|kockazat|strategia|tervezd)\b/.test(q)||q.length>400)mode='balanced';
  else mode='eco';
 }
 return Object.freeze({mode,model:MODELS[mode],maxOutput:mode==='eco'&&!route.overview&&!route.deepResearch?1200:LIMITS[mode],effort:mode==='eco'?'low':mode==='max'||route.deepResearch?'medium':'low'});
}
export function normalizeMode(mode){return mode===undefined?'auto':MODES.includes(mode)?mode:null}
export function reservePayload(payload){
 const rates=RATES[payload.model];
 if(!rates||payload.service_tier!=='default'||payload.store!==false||!Number.isSafeInteger(payload.max_output_tokens)||payload.max_output_tokens<1||payload.max_output_tokens>128000)throw Error('UNSAFE_PAYLOAD');
 const bytes=new TextEncoder().encode(JSON.stringify(payload)).length;
 if(bytes>65_536)throw Error('INPUT_LIMIT');
 if(payload.tools?.length){
  if(payload.max_output_tokens>6000||payload.model!==WEB_MODEL||payload.tools.length!==1||payload.tools[0].type!=='web_search'||!['low','medium','high'].includes(payload.tools[0].search_context_size)||payload.tools[0].return_token_budget!=='default'||payload.max_tool_calls!==1)throw Error('TOOL_LIMIT');
  // Very conservative hold for web search, including potential long-context
  // token rates. Not a provider-side hard billing limit.
  return WEB_RESERVE;
 }
 // Byte count plus serialization allowance is a conservative input estimate
 // for the short text-only requests; no cache discount assumed.
 return Math.ceil(((bytes+2048)*rates[0]+payload.max_output_tokens*rates[1])*1.25);
}
export function actualCost(response,model,webAllowed=false){
 const rates=RATES[model],u=response?.usage;
 if(!rates||!u||![u.input_tokens,u.output_tokens].every(x=>Number.isSafeInteger(x)&&x>=0))return null;
 const web=(response.output||[]).filter(x=>x.type==='web_search_call').length;
 if(web>1||(!webAllowed&&web))return null;
 if(response.service_tier&&!['default','standard'].includes(response.service_tier))return null;
 const long=u.input_tokens>272000;
 // Deliberately do not claim a cached-input discount for the pilot ledger.
 const value=u.input_tokens*rates[long?2:0]+u.output_tokens*rates[long?3:1]+web*10_000_000;
 return Number.isSafeInteger(value)?value:null;
}
export async function guardedCall({payload,reserve,settle,invoke,signal}){
 if(signal?.aborted)throw new DOMException('Aborted','AbortError');
 const amount=reservePayload(payload);
 const hold=await reserve(amount);
 if(!hold?.ok||!hold.id)throw Object.assign(Error('Cost Guard: nincs elegendő keret.'),{code:'BUDGET'});
 // A network failure, cancellation or missing usage leaves the reservation
 // in place. Never release an uncertain charge, never retry a paid request.
 const out=await invoke(payload);
 const cost=actualCost(out,payload.model,!!payload.tools?.length);
 if(cost===null)throw Object.assign(Error('Cost Guard: elszámolás nem igazolható.'),{code:'USAGE_UNKNOWN'});
 const result=await settle(hold.id,cost);
 if(!result?.ok)throw Object.assign(Error('Cost Guard: elszámolás függőben.'),{code:'SETTLEMENT'});
 return {out,spent:result.spent,overrun:!!result.overrun};
}
