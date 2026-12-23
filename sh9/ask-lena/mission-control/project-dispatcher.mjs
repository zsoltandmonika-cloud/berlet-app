import {createHash} from 'node:crypto';
import {normalizeProjectBatch,projectBatchDigest,repository} from './project-workspace.mjs';

const sha40=/^[a-f0-9]{40}$/;
const sha64=/^[a-f0-9]{64}$/;
const maxPaths=12;
const travelRoutes=[
'sh9/smart-travel/index.html',
'sh9/smart-travel/public-transport/index.html',
'sh9/smart-travel/public-transport/bkk/index.html',
'sh9/smart-travel/public-transport/bkk/grand-concept/index.html',
'sh9/smart-travel/public-transport/mav/index.html',
'sh9/smart-travel/public-transport/volan/index.html',
'sh9/smart-travel/public-transport/smart-trip/index.html',
'sh9/smart-travel/my-trips/index.html',
'sh9/smart-travel/taxi/index.html'];
const policies={
 'MC-002':{root:'sh9/smart-travel/',routes:travelRoutes,hero:'sh9/assets/SH9_Smart_Travel_Hero_GS_v1.png',dimensions:'1402x1122'},
 'MC-003':{root:'sh9/wallet/',routes:['sh9/wallet/index.html'],hero:'sh9/wallet/smart-valet-hero-gs-v1.png',dimensions:'1920x1080'}
};
export const sha256=x=>createHash('sha256').update(x).digest('hex');
function stable(v){if(Array.isArray(v))return v.map(stable);if(v&&typeof v==='object')return Object.fromEntries(Object.keys(v).sort().map(k=>[k,stable(v[k])]));return v}
const stableJson=v=>JSON.stringify(stable(v));
const safe=(v,n=12000)=>typeof v==='string'&&v.length>0&&v.length<=n&&!v.includes('\0');

export function verifyProjectRegistryRow(row){
 if(!row||!['MC-002','MC-003'].includes(row.request_id))throw Error('UNAPPROVED_PROJECT_REQUEST');
 if(row.state!=='draft'||row.executor!=='oracle-project-v1'||row.runtime_mission_id!==null)throw Error('PROJECT_NOT_DISPATCHABLE');
 if(!sha64.test(row.scope_sha256??'')||!safe(row.canonical,180000)||sha256(row.canonical)!==row.scope_sha256)throw Error('REGISTRY_CANONICAL_HASH_INVALID');
 let s;try{s=JSON.parse(row.canonical)}catch{throw Error('REGISTRY_CANONICAL_INVALID')}
 if(!row.scope||stableJson(s)!==stableJson(row.scope))throw Error('REGISTRY_SCOPE_MISMATCH');
 const p=policies[row.request_id];
 if(s.requestId!==row.request_id||s.repository!==repository||!sha40.test(s.baseCommit??''))throw Error('PROJECT_IDENTITY_INVALID');
 if(s.extraBudgetHuf!==0||s.priority!=='P0'||s.priorityRank!==100||s.reasoningEffort!=='max'||s.executionProfile!=='MAX'||s.executionMode!=='fully-autonomous-within-locked-scope'||s.releasePolicy!=='autonomous-after-independent-qa-with-rollback')throw Error('PROJECT_POLICY_INVALID');
 if(s.approval?.ownerExplicitlyApprovedThisExactScope!==true||s.approval?.additionalRoutineApprovalRequired!==false)throw Error('OWNER_APPROVAL_NOT_VERIFIED');
 const a=s.autonomy,stops=a?.stopOn;
 if(a?.runFromStartToFinish!==true||a?.autoContinueAcrossMilestones!==true||a?.noRoutineIntermediateApprovals!==true||a?.autoMergeAndDeployOnlyAfterIndependentQa!==true||!Array.isArray(stops)||!['any unapproved color token','scope expansion or unrelated module change','incremental spend above 0 HUF','security or privacy regression','missing or unverified authorization','failed independent QA or failed rollback check'].every(x=>stops.includes(x)))throw Error('AUTONOMY_GUARD_INVALID');
 if(!Array.isArray(s.milestones)||s.milestones.length!==6||s.milestones.some((m,i)=>m?.id!=='M'+(i+1)||!safe(m.name,160)||!safe(m.acceptance,5000)))throw Error('MILESTONE_SCOPE_INVALID');
 const h=s.heroImage;
 if(h?.targetPath!==p.hero||h.generateNew!==true||h.targetDimensions!==p.dimensions||h.noTextOrLogos!==true||h.noImageDistortionOrForcedCrop!==true||h.preserveExistingHeroAspectRatio!==true||h.useOnlyApprovedGoldenStandardPalette!==true||h.profileNeutralBaseWithApprovedThemeOverlays!==true)throw Error('HERO_ASSET_SCOPE_INVALID');
 if(row.request_id==='MC-003'&&(h.noQROrBarcodes!==true||h.noRealCardNumbersOrPersonalData!==true))throw Error('WALLET_HERO_SAFETY_INVALID');
 const routes=row.request_id==='MC-002'?s.references?.activeRouteInventory:[s.references?.walletHome];
 if(stableJson(routes)!==stableJson(p.routes))throw Error('APPROVED_ROUTE_INVENTORY_MISMATCH');
 if(row.request_id==='MC-003'&&s.references?.walletTheme!=='sh9/wallet/smart-valet-sho-theme-v2.css')throw Error('WALLET_THEME_REFERENCE_INVALID');
 if(s.references?.goldenStandard!=='sh9/shared/golden-standard-v23.json'||s.references?.screenGroup!=='sh9/SHO_SCREEN_GROUP_GOLDEN_STANDARD_V13.md'||!sha40.test(s.references?.goldenStandardReferenceCommit??'')||!safe(s.references?.unifiedDock,180)||!safe(s.project,160)||!safe(s.name,160)||!safe(s.objective,5000))throw Error('GOLDEN_STANDARD_REFERENCE_INVALID');
 return {requestId:row.request_id,registryDigest:row.scope_sha256,sourceBaseCommit:s.baseCommit,project:s.project,name:s.name,objective:s.objective,scope:s,routes:[...routes],moduleRoot:p.root,heroTarget:p.hero,heroDimensions:p.dimensions};
}

function attr(tag,name){const m=tag.match(new RegExp(name+"\\s*=\\s*['\"]([^'\"]+)['\"]","i"));return m?.[1]??""}
function repoPath(from,raw){
 if(typeof raw!=='string'||!raw.trim()||/^(?:[a-z]+:|\/\/|#|data:|javascript:)/i.test(raw.trim()))return null;
 let value=raw.trim().split('#')[0].split('?')[0],parts;
 if(value.startsWith('/berlet-app/')){value=value.slice(11);parts=[]}
 else if(value.startsWith('/')){value=value.slice(1);parts=[]}
 else{parts=from.split('/');parts.pop()}
 for(const encoded of value.split('/')){
  if(!encoded||encoded==='.')continue;
  let segment;try{segment=decodeURIComponent(encoded)}catch{throw Error('REPOSITORY_PATH_ENCODING_INVALID')}
  if(segment==='..'){if(!parts.length)throw Error('REPOSITORY_PATH_ESCAPE');parts.pop()}
  else{if(segment.includes('/')||segment.includes('\\'))throw Error('REPOSITORY_PATH_INVALID');parts.push(segment)}
 }
 const path=parts.join('/');
 return path.startsWith('sh9/')||path.startsWith('healthhub/')?path:null;
}
function stylesheets(html,route,root,readonly){
 const out=[];
 for(const m of html.matchAll(/<link\b[^>]*>/gi)){
  const tag=m[0];if(!/\bstylesheet\b/i.test(attr(tag,'rel')))continue;
  const path=repoPath(route,attr(tag,'href'));if(!path)continue;
  if(path.startsWith(root))out.push(path);
  else if(path.startsWith('sh9/shared/')||path.startsWith('healthhub/'))readonly.add(path);
  else throw Error('CROSS_MODULE_STYLESHEET_REQUIRES_REVIEW');
 }
 return [...new Set(out)];
}
function imports(css,path,root,readonly){
 const out=[],re=/@import\s+(?:url\(\s*)?["']?([^"')\s;]+)["']?\s*\)?[^;]*;/gi;
 for(const m of css.matchAll(re)){
  const p=repoPath(path,m[1]);if(!p)continue;
  if(p.startsWith(root))out.push(p);
  else if(p.startsWith('sh9/shared/')||p.startsWith('healthhub/'))readonly.add(p);
  else throw Error('CROSS_MODULE_CSS_IMPORT_REQUIRES_REVIEW');
 }
 return [...new Set(out)];
}
function partition(paths){
 if(paths.length<2)throw Error('PROJECT_BATCH_TOO_SMALL');
 const out=[];for(let i=0;i<paths.length;i+=maxPaths)out.push(paths.slice(i,i+maxPaths));
 if(out.at(-1).length===1){
  if(out.length<2||out.at(-2).length<3)throw Error('PROJECT_BATCH_PARTITION_INVALID');
  const last=out.pop()[0],previous=out.pop(),moved=previous.pop();
  out.push(previous,[moved,last]);
 }
 return out.map((paths,i)=>({id:'B'+String(i+1).padStart(2,'0'),paths}));
}

export async function resolveProjectRecipe({row,targetCommit,readSource}){
 const v=verifyProjectRegistryRow(row);
 if(!sha40.test(targetCommit??'')||typeof readSource!=='function')throw Error('TARGET_REPOSITORY_SNAPSHOT_REQUIRED');
 const readonly=new Set(),editable=new Set(),fileHashes={},groups=[];
 async function readSame(path){
  const [before,after]=await Promise.all([readSource(v.sourceBaseCommit,path),readSource(targetCommit,path)]);
  if(typeof before!=='string'||typeof after!=='string')throw Error('PINNED_SOURCE_MISSING');
  const hash=sha256(before);if(sha256(after)!==hash)throw Error('BASELINE_DRIFT_REQUIRES_REVIEW');
  fileHashes[path]=hash;return before;
 }
 for(const route of v.routes){
  if(!route.startsWith(v.moduleRoot)||!route.endsWith('.html'))throw Error('ROUTE_OUTSIDE_APPROVED_MODULE');
  const html=await readSame(route),group=[route],pending=stylesheets(html,route,v.moduleRoot,readonly),seen=new Set();
  editable.add(route);
  while(pending.length){
   const path=pending.shift();if(seen.has(path))continue;seen.add(path);
   if(!path.startsWith(v.moduleRoot)||!path.endsWith('.css'))throw Error('CSS_OUTSIDE_APPROVED_MODULE');
   const css=await readSame(path);editable.add(path);group.push(path);
   for(const p of imports(css,path,v.moduleRoot,readonly))if(!seen.has(p))pending.push(p);
  }
  groups.push({route,paths:[...new Set(group)]});
 }
 const [oldAsset,newAsset]=await Promise.all([readSource(v.sourceBaseCommit,v.heroTarget),readSource(targetCommit,v.heroTarget)]);
 if(oldAsset!==null||newAsset!==null)throw Error('HERO_ASSET_TARGET_ALREADY_EXISTS');
 const editablePaths=[...editable].sort(),batches=partition(editablePaths);
 for(const value of Object.values(v.scope.references)){
  for(const item of Array.isArray(value)?value:[value]){
   if(typeof item==='string'&&(item.startsWith('sh9/')||item.startsWith('healthhub/'))&&!editable.has(item))readonly.add(item);
  }
 }
 const readOnlyPaths=[...readonly].filter(p=>!editable.has(p)).sort();
 const fileManifest=Object.fromEntries(Object.entries(fileHashes).sort(([a],[b])=>a.localeCompare(b)));
 const assetTargets=[{path:v.heroTarget,dimensions:v.heroDimensions,generateNew:true}];
 const executionDigest=sha256(stableJson({requestId:v.requestId,registryDigest:v.registryDigest,sourceBaseCommit:v.sourceBaseCommit,targetBaseCommit:targetCommit,editablePaths,fileManifest,assetTargets}));
 return {version:1,requestId:v.requestId,project:v.project,name:v.name,objective:v.objective,registryDigest:v.registryDigest,sourceBaseCommit:v.sourceBaseCommit,targetBaseCommit:targetCommit,executionDigest,routes:v.routes,routeGroups:groups,editablePaths,readOnlyPaths,fileHashes:fileManifest,batches,assetTargets,milestones:v.scope.milestones.map(m=>({id:m.id,name:m.name,acceptance:m.acceptance}))};
}

export function createBatchScope(plan,batch,milestoneId){
 const milestone=plan.milestones.find(m=>m.id===milestoneId);
 if(!milestone||!plan.batches.some(b=>b.id===batch.id&&stableJson(b.paths)===stableJson(batch.paths)))throw Error('UNVERIFIED_PROJECT_BATCH');
 const requirements=[
  'Verified owner registry SHA-256: '+plan.registryDigest,
  'Execution recipe SHA-256: '+plan.executionDigest,
  'Project: '+plan.project,
  'Objective: '+plan.objective+'; '+plan.name+' — '+milestone.name,
  'Acceptance: '+milestone.acceptance,
  'Only these HTML/CSS files may change: '+batch.paths.join(', '),
  'No JavaScript, shared files, tests, auth, APIs, storage, dependencies, worker code or workflows.',
  'No extra spend. Return a data-only patch; do not claim QA passed.'
 ].join('\n');
 const scope=normalizeProjectBatch({repository,requestId:plan.requestId,baseCommit:plan.targetBaseCommit,milestone:Number(milestoneId.slice(1)),requirements,paths:batch.paths,extraBudgetHuf:0});
 return {scope,approvedDigest:projectBatchDigest(scope)};
}
