'use strict';
// Preserve both original and generated CSS in mutually exclusive browser scopes.
// This builds a new candidate; no changes to the immutable W5 or prior supplement.
const {createHash}=require('node:crypto');
const sha=x=>createHash('sha256').update(x).digest('hex');
const guard=(ok,code)=>{if(!ok)throw Error(code)};
const theme='sh9/wallet/smart-valet-sho-theme-v2.css';
const paths=['sh9/wallet/smart-valet-smart-access-v13.css','sh9/wallet/smart-valet-budapestgo-v21.css','sh9/wallet/smart-valet-cloud-status-v22.css'].sort();
function safeScopedCSS(source){
 guard(typeof source==='string'&&source.length>0&&source.length<100000&&!source.includes('\0'),'SCOPED_CSS_INVALID');
 // Only style rules and conditional groups are supported in these three files.
 // Reject global at-rules such as imports, fonts, keyframes, namespaces, and layers.
 const rules=source.replace(/\/\*[\s\S]*?\*\//g,'').matchAll(/@([a-z-]+)/gi);
 for(const r of rules)guard(['media','supports'].includes(r[1].toLowerCase()),'SCOPED_CSS_AT_RULE_NOT_SUPPORTED');
 return source;
}
function buildScopedWallet({plan,w5,supp,readOriginal}){
 guard(plan?.requestId==='MC-003'&&w5.baseCommit===plan.targetBaseCommit&&supp.baseCommit===plan.targetBaseCommit&&supp.w5ManifestSha256===w5.manifestSha256&&supp.registryDigest===plan.registryDigest&&supp.priorExecutionDigest===plan.executionDigest,'SCOPED_WALLET_IDENTITY_MISMATCH');
 guard(JSON.stringify(w5.files.map(f=>f.path).sort())===JSON.stringify(paths)&&supp.files.length===1&&supp.files[0].path===theme,'SCOPED_WALLET_FILE_SCOPE_MISMATCH');
 const files=[];
 for(const f of w5.files){
  const before=readOriginal(f.path);
  guard(sha(before)===f.originalSha256&&plan.fileHashes[f.path]===f.originalSha256&&sha(f.content)===f.sha256,'SCOPED_SOURCE_HASH_MISMATCH');
  const content='/* MC-003 W5: mutually exclusive Original / Quiet Luxury. */\n@scope (:root:not([data-sho-quiet-luxury="on"])) {\n'+safeScopedCSS(before)+'\n}\n@scope (:root[data-sho-quiet-luxury="on"]) {\n'+safeScopedCSS(f.content)+'\n}\n';
  files.push({path:f.path,originalSha256:f.originalSha256,sha256:sha(content),content});
 }
 const f=supp.files[0],before=readOriginal(theme);
 guard(sha(before)===f.originalSha256&&plan.fileHashes[theme]===f.originalSha256&&sha(f.content)===f.sha256&&f.content===before+'\n'+supp.css,'SCOPED_TOKEN_SUPPLEMENT_MISMATCH');
 const oldSelector=':root:has(body[data-lp-module="wallet"])',oldM=':root[data-sh9-golden-profile="m"]:has(body[data-lp-module="wallet"])';
 guard(supp.css.split(oldSelector).length===2&&supp.css.split(oldM).length===2,'SCOPED_TOKEN_SELECTOR_MISMATCH');
 const css=supp.css.replace(oldSelector,':root[data-sho-quiet-luxury="on"]:has(body[data-lp-module="wallet"])').replace(oldM,':root[data-sho-quiet-luxury="on"][data-sh9-golden-profile="m"]:has(body[data-lp-module="wallet"])');
 const content=before+'\n'+css;
 files.push({path:theme,originalSha256:f.originalSha256,sha256:sha(content),content});
 return {version:1,requestId:'MC-003',status:'theme-scoped-candidate',baseCommit:plan.targetBaseCommit,registryDigest:plan.registryDigest,priorExecutionDigest:plan.executionDigest,w5ManifestSha256:w5.manifestSha256,supplementSha256:sha(JSON.stringify(supp)),files,productionWrites:false,releaseAuthorized:false};
}
module.exports={buildScopedWallet};
