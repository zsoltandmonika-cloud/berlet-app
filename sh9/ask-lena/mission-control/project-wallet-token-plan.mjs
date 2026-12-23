// Deterministic, private Wallet token supplement. Never edits the checked-out repo or existing W5 artifact.
import {createHash} from 'node:crypto';
import {readFileSync,lstatSync,writeFileSync,mkdirSync,existsSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {homedir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
const sha=s=>createHash('sha256').update(s).digest('hex');
const theme='sh9/wallet/smart-valet-sho-theme-v2.css';
const manifestPath='sh9/shared/golden-standard-v23.json';
const w5=['sh9/wallet/smart-valet-smart-access-v13.css','sh9/wallet/smart-valet-budapestgo-v21.css','sh9/wallet/smart-valet-cloud-status-v22.css'].sort();
const required=['--ql-bg','--ql-surface','--ql-primary','--ql-highlight','--ql-edge','--ql-glow','--ql-text','--ql-muted','--ql-glass','--ql-shadow','--sho-bar-metal'];
const validSha=s=>/^[a-f0-9]{64}$/.test(s??'');
const assert=(ok,code)=>{if(!ok)throw Error(code)};
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
export function createWalletTokenSupplement({plan,artifact,manifest,originalTheme,readOriginal}){
 assert(plan?.requestId==='MC-003'&&/^[a-f0-9]{40}$/.test(plan.targetBaseCommit??'')&&artifact?.baseCommit===plan.targetBaseCommit&&validSha(plan.executionDigest)&&validSha(plan.registryDigest)&&plan.editablePaths?.includes(theme),'WALLET_APPROVED_SCOPE_REQUIRED');
 assert(Array.isArray(artifact.files)&&same(artifact.files.map(x=>x.path).sort(),w5),'W5_FILE_SCOPE_MISMATCH');
 const fileManifest=artifact.files.map(({content,...f})=>f);
 assert(sha(JSON.stringify(fileManifest))===artifact.manifestSha256,'W5_MANIFEST_MISMATCH');
 const used=new Set();
 for(const f of artifact.files){
  assert(typeof f.content==='string'&&sha(f.content)===f.sha256&&sha(readOriginal(f.path))===f.originalSha256&&plan.fileHashes[f.path]===f.originalSha256,'W5_SOURCE_HASH_MISMATCH');
  for(const m of f.content.matchAll(/var\(\s*(--(?:ql-[\w-]+|sho-bar-metal))\b/g))used.add(m[1]);
 }
 assert(sha(originalTheme)===plan.fileHashes[theme],'WALLET_THEME_DRIFT');
 assert(manifest?.schemaVersion===1&&manifest.reference?.mainPageRevision===23&&manifest.reference?.commit==='55cad662383802714170cadb969182b67c0d3fce','V23_REFERENCE_MISMATCH');
 const z=manifest.profiles?.z?.tokens,m=manifest.profiles?.m?.tokens;
 const keys=[...new Set([...required,...used])].sort();
 // Manifest is trusted from the approved immutable snapshot. Reject structural CSS injection.
 for(const profile of [z,m])for(const key of keys){
  const v=profile?.[key];
  assert(typeof v==='string'&&v.length>0&&v.length<2000&&!/[{};\r\n]/.test(v),'V23_TOKEN_INVALID');
  for(const r of v.matchAll(/var\(\s*(--[\w-]+)/g))assert(keys.includes(r[1]),'V23_DEPENDENCY_MISSING');
 }
 const decl=p=>keys.map(k=>' '+k+':'+p[k]+';').join('\n');
 // The Wallet already uses the root data-sh9-golden-profile attribute; keep scope local.
 const css='/* MC-003 V23 token supplement; candidate only, not approved for release. */\n'+
 ':root:has(body[data-lp-module="wallet"]){\n'+decl(z)+'\n}\n'+
 ':root[data-sh9-golden-profile="m"]:has(body[data-lp-module="wallet"]){\n'+decl(m)+'\n}\n';
 const content=originalTheme+'\n'+css;
 return {version:1,requestId:'MC-003',status:'token-supplement-proposed',baseCommit:plan.targetBaseCommit,registryDigest:plan.registryDigest,priorExecutionDigest:plan.executionDigest,w5ManifestSha256:artifact.manifestSha256,sourceManifestSha256:sha(JSON.stringify(manifest)),tokens:keys,files:[{path:theme,originalSha256:sha(originalTheme),sha256:sha(content),content}],css,qa:'STATIC_ONLY',productionWrites:false,releaseAuthorized:false};
}
function loadEnvelope(p,key){
 const st=lstatSync(p);assert(st.isFile()&&!st.isSymbolicLink()&&st.uid===process.getuid()&&(st.mode&0o077)===0&&st.size<4000000,'UNSAFE_LOCAL_ARTIFACT');
 const e=JSON.parse(readFileSync(p,'utf8'));assert(typeof e.payload==='string'&&sha(e.payload)===e[key],'LOCAL_ARTIFACT_INTEGRITY_FAILED');return JSON.parse(e.payload);
}
function main(){
 assert(process.platform==='linux'&&process.getuid()!==0,'OWNER_LOCAL_LINUX_REQUIRED');process.umask(0o077);
 const home=homedir(),state=join(home,'.local/state'),dir=join(state,'sho-mc-project-execution');
 const record=loadEnvelope(join(state,'sho-mc-project-plans','MC-003.json'),'digest');
 const plan=record.plan;
 assert(record.status==='plan-verified'&&record.executionStarted===false&&record.productionWrites===false&&record.registryDigest===plan.registryDigest,'VERIFIED_PLAN_REQUIRED');
 const artifact=loadEnvelope(join(dir,'MC-003-W5-M2.json'),'sha256'),pilot=loadEnvelope(join(dir,'MC-003-W5-pilot.json'),'sha256');
 assert(pilot.status==='candidate-ready'&&pilot.receipts?.length===1&&pilot.receipts[0].batchId==='W5'&&pilot.receipts[0].manifestSha256===artifact.manifestSha256&&pilot.productionWrites===false&&pilot.releaseAuthorized===false,'W5_PILOT_NOT_VERIFIED');
 assert(/^[a-f0-9]{40}$/.test(plan.sourceBaseCommit??'')&&/^[a-f0-9]{40}$/.test(plan.targetBaseCommit??''),'PINNED_COMMIT_REQUIRED');
 const repo=join(home,'sho-mc-dynamic.jtRHhd'),read=(ref,p)=>execFileSync('git',['-C',repo,'show',ref+':'+p],{encoding:'utf8',maxBuffer:1000000});
 const manifest=JSON.parse(read(plan.sourceBaseCommit,manifestPath));
 const supplement=createWalletTokenSupplement({plan,artifact,manifest,originalTheme:read(plan.targetBaseCommit,theme),readOriginal:p=>read(plan.targetBaseCommit,p)});
 const out=join(dir,'MC-003-W5-token-supplement.json'),payload=JSON.stringify(supplement);
 if(existsSync(out)){
  const previous=loadEnvelope(out,'sha256');assert(sha(JSON.stringify(previous))===sha(payload),'SUPPLEMENT_ALREADY_EXISTS_REVIEW');
 }else writeFileSync(out,JSON.stringify({payload,sha256:sha(payload)}),{flag:'wx',mode:0o600});
 console.log('MC-003 W5_TOKEN_SUPPLEMENT=READY TOKENS='+supplement.tokens.length+' PROFILES=2 STATIC_QA=PASS BROWSER_QA=NOT_RUN');
 console.log('W5_ARTIFACT_UNCHANGED=YES PRODUCTION_WRITES=NO AI_CALLS=NOT_STARTED RELEASE=NOT_AUTHORIZED');
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){try{main()}catch(e){console.error('WALLET_TOKEN_HOLD='+(/^[A-Z_]{1,100}$/.test(e?.message??'')?e.message:'LOCAL_SUPPLEMENT_FAILED'));process.exitCode=1}}
