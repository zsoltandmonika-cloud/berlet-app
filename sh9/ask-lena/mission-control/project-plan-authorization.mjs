// An explicit local owner policy is authorization to use the included plan,
// not an assertion that provider billing was inspected. No paid fallback.
import {join} from 'node:path';
import {lstatSync,readFileSync,existsSync} from 'node:fs';
import {sha256} from './project-dispatcher.mjs';
export const ownerPlanPolicy=Object.freeze({version:1,source:'owner-plan-settings',provider:'openai_chatgpt_plan',budgetHuf:0,creditUseAllowed:false,automaticCreditPurchases:false,paidFallback:false,stopAtLimit:true});
export function isPlanExecutionAuthorized(f){
 return f?.planOnly===true&&(
  f.verified===true&&f.extraSpendHuf===0||
  f.authorizationVerified===true&&f.verified===false&&f.source==='owner-plan-settings'&&f.providerBillingVerified===false&&f.budgetHuf===0&&f.extraSpendHuf===null&&f.creditUseAllowed===false&&f.automaticCreditPurchases===false&&f.paidFallback===false&&f.stopAtLimit===true&&/^[a-f0-9]{64}$/.test(f.evidenceSha256??'')
 );
}
export function readOwnerPlanAuthorization(home){
 const dir=join(home,'.config/sho-mc-independent-sources'),path=join(dir,'owner-plan-policy.json');
 const denied={verified:false,authorizationVerified:false,planOnly:false,extraSpendHuf:null,reason:'OWNER_PLAN_POLICY_UNAVAILABLE'};
 if(!existsSync(path))return denied;
 const d=lstatSync(dir),s=lstatSync(path);
 if(!d.isDirectory()||d.isSymbolicLink()||d.uid!==process.getuid()||(d.mode&0o077)!==0||!s.isFile()||s.isSymbolicLink()||s.uid!==process.getuid()||(s.mode&0o077)!==0||s.size>4096)return denied;
 try{
  const p=JSON.parse(readFileSync(path,'utf8'));
  if(Object.keys(p).length!==Object.keys(ownerPlanPolicy).length||!Object.entries(ownerPlanPolicy).every(([k,v])=>p[k]===v))return denied;
  return {...ownerPlanPolicy,verified:false,authorizationVerified:true,providerBillingVerified:false,planOnly:true,extraSpendHuf:null,evidenceSha256:sha256(JSON.stringify(ownerPlanPolicy))};
 }catch{return denied}
}
