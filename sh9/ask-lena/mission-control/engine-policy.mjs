// M0 engine eligibility policy. Pure function; never use client assertions as authorization.
// Evidence must be populated by a trusted server-side adapter; this module does not authenticate.
export function engineEligibility(mode, evidence) {
  const required = {chatgpt:["chatgpt"],codex:["codex"],hybrid:["chatgpt","codex"]};
  if (!Object.hasOwn(required,mode)) return {allowed:false,reasons:["UNKNOWN_MODE"]};
  const reasons=[];
  for(const name of required[mode]) {
    const item=evidence?.[name];
    if(item?.authenticated!==true) reasons.push(name+":AUTH_UNVERIFIED");
    if(item?.supportedRuntime!==true) reasons.push(name+":RUNTIME_UNVERIFIED");
    if(item?.planEntitlement!==true) reasons.push(name+":ENTITLEMENT_UNVERIFIED");
    if(item?.zeroExtraCost!==true) reasons.push(name+":COST_UNVERIFIED");
    if(item?.liveTestPassed!==true) reasons.push(name+":LIVE_TEST_UNVERIFIED");
  }
  return {allowed:reasons.length===0,reasons};
}
