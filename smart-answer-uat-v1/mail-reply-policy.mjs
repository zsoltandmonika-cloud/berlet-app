// Billing mode is selected by trusted application configuration, never a request.
// Legacy zero-credit behavior remains the default; paid use is the existing pool only.
const common=Object.freeze({mailConsent:true,generationEntitled:true,paidFallback:false,
 autoPurchase:false,autoReset:false,retries:0,tools:false,externalContext:false,
 retention:false,training:false,contentLogging:false,draftOnly:true});
export function requiredReplyPolicy(mode='zero_credit',layer='server'){
 if(!['zero_credit','existing_pool'].includes(mode)||!['controller','server','browser'].includes(layer))return null;
 const billing=mode==='zero_credit'
  ?{creditUse:false,...(layer!=='browser'?{zeroIncrementalCost:true}:{}),...(layer!=='controller'?{maxCostFt:0}:{})}
  :{creditUse:true,zeroIncrementalCost:false,billingRoute:'existing_ask_lena_pool',sameLedger:true};
 return Object.freeze({...common,...(layer!=='controller'?{permitted:true,budgetAuthorized:true}:{}),...billing});
}
export function matchesReplyPolicy(actual,required){
 return !!actual&&!!required&&Object.entries(required).every(([k,v])=>Object.hasOwn(actual,k)&&actual[k]===v);
}
