import test from 'node:test';
import assert from 'node:assert/strict';
import {repository,sha256,projectBatchDigest,buildProjectPatch,generateProjectCandidate} from './project-workspace.mjs';
import {createProjectPublisher} from './project-publisher.mjs';
const base='a'.repeat(40),tree='b'.repeat(40),newTree='c'.repeat(40),head='d'.repeat(40),merged='e'.repeat(40),p1='sh9/ask-lena/cognitive-max.html',p2='sh9/ask-lena/native-bridge-ui.mjs';
const scope={repository,requestId:'MC-SEARCH-001',baseCommit:base,milestone:2,requirements:'Connect browser assets',paths:[p1,p2],extraBudgetHuf:0},digest=projectBatchDigest(scope);
const originals=new Map([[p1,'<main>old</main>'],[p2,null]]);
const patch={version:1,changes:[{path:p1,operation:'replace',old:'old',new:'new'},{path:p2,operation:'create',content:'export const version=1;'}]};
const candidate=buildProjectPatch(scope,originals,patch);
test('one approved batch really changes two files and preserves original snapshot',async()=>{
 const x=await generateProjectCandidate({scope,approvedDigest:digest,readOriginal:async(ref,p)=>{assert.equal(ref,base);return originals.get(p)},generate:async prompt=>{assert.match(prompt,/Pinned sources/);return JSON.stringify(patch)}});
 assert.equal(x.files.length,2);assert.equal(x.files[0].content,'<main>new</main>');assert.equal(x.files[1].content,'export const version=1;');assert.equal(originals.get(p1),'<main>old</main>');assert.equal(originals.get(p2),null);assert.equal(x.manifestSha256,candidate.manifestSha256);
});
test('blocks unapproved scope, unauthorized files, test and workflow edits, ambiguous anchors and partial changes',async()=>{
 await assert.rejects(generateProjectCandidate({scope,approvedDigest:'bad',readOriginal:()=>{throw Error('must not read')},generate:()=>{throw Error('must not call')}}),/SCOPE_NOT_APPROVED/);
 for(const path of ['sh9/ask-lena/../secret.js','.github/workflows/ci.yml','sh9/ask-lena/qa/test.mjs','sh9/ask-lena/mission-control/worker.mjs','sh9/ask-lena/config.js'])assert.throws(()=>projectBatchDigest({...scope,paths:[p1,path]}),/INVALID_PROJECT_SCOPE/);
 assert.throws(()=>buildProjectPatch(scope,originals,{version:1,changes:[...patch.changes,{path:'sh9/elsewhere/index.html',operation:'create',content:'x'}]}),/PATH_OUTSIDE_SCOPE/);
 assert.throws(()=>buildProjectPatch(scope,new Map([[p1,'old old'],[p2,null]]),patch),/PATCH_ANCHOR_NOT_UNIQUE/);
 assert.equal(originals.get(p1),'<main>old</main>');
});
function fake({qaPass=true,baseDrift=false,pagesPass=true}={}){
 let branch=null,main=base,pr=null,mergeCalls=0,treeWrites=0,token='synthetic-project-token-only-123456789';
 const fetcher=async(url,o={})=>{
  const u=new URL(url),path=u.pathname.replace('/repos/'+repository,'');
  if(u.origin==='https://zsoltandmonika-cloud.github.io'){
   assert.equal(o.headers?.authorization,undefined);
   const p=u.pathname.replace('/berlet-app/',''),f=candidate.files.find(x=>x.path===p);return new Response(f?.content??'',{status:f?200:404})
  }
  assert.equal(u.origin,'https://api.github.com');assert.equal(o.headers.authorization,'Bearer '+token);assert.equal(o.redirect,'error');
  const body=o.body?JSON.parse(o.body):null;const ok=x=>new Response(JSON.stringify(x));
  if(path==='/contents/'+p1)return ok({type:'file',encoding:'base64',size:Buffer.byteLength(originals.get(p1)),content:Buffer.from(originals.get(p1)).toString('base64')});
  if(path==='/contents/'+p2)return new Response('{}',{status:404});
  if(path==='/git/ref/heads/main')return ok({object:{sha:main}});
  if(path.startsWith('/git/ref/heads/mc-project/'))return branch?ok({object:{sha:head}}):new Response('{}',{status:404});
  if(path==='/git/commits/'+base)return ok({tree:{sha:tree}});
  if(path==='/git/trees'){assert.equal(body.tree.length,2);treeWrites++;return ok({sha:newTree})}
  if(path==='/git/commits'){assert.deepEqual(body.parents,[base]);return ok({sha:head})}
  if(path==='/git/refs'){branch=body.ref.slice('refs/heads/'.length);return ok({ref:body.ref,object:{sha:head}})}
  if(path==='/pulls'&&o.method==='POST'){pr={number:77,state:'open',head:{sha:head,ref:branch},base:{sha:base,ref:'main'}};return ok(pr)}
  if(path==='/pulls/77')return ok(pr);
  if(path==='/actions/workflows/sho-cognitive-max-qa.yml/runs')return ok({workflow_runs:[{id:12,path:'.github/workflows/sho-cognitive-max-qa.yml',event:'pull_request',head_sha:head,status:'completed',conclusion:qaPass?'success':'failure',pull_requests:[{number:77,head:{sha:head},base:{sha:base}}]}]});
  if(path==='/actions/runs/12/jobs')return ok({jobs:['regression','chromium'].map(name=>({name,status:'completed',conclusion:'success'}))});
  if(path==='/pulls/77/merge'){mergeCalls++;assert.equal(body.sha,head);main=merged;return ok({merged:true,sha:merged})}
  if(path==='/actions/runs')return ok({workflow_runs:[{id:13,name:'pages build and deployment',head_sha:merged,event:'push',status:'completed',conclusion:pagesPass?'success':'failure'}]});
  throw Error(path)
 };
 return {fetcher,token,counts:()=>({mergeCalls,treeWrites}),drift:()=>{main='f'.repeat(40)},qaFail:()=>{qaPass=false}};
}
const accept=async({receipt})=>({approved:true,scopeDigest:receipt.scopeDigest,head:receipt.head,base:receipt.base,planOnly:true,liveUat:true,mobileUat:true});
test('trusted publisher commits both files atomically, checks exact independent CI, merges and verifies deployed content',async()=>{
 const f=fake(),pub=createProjectPublisher({token:f.token,fetcher:f.fetcher,verifyAcceptance:accept});
 const r=await pub.stage({scope,approvedDigest:digest,candidate});
 assert.equal(r.files.length,2);assert.equal(r.stage,'candidate');assert.equal((await pub.verifyQA(r)).runId,12);
 const merged=await pub.release(r),published=await pub.verifyPages(merged);assert.equal(published.stage,'published');assert.equal(published.pagesRun,13);assert.deepEqual(f.counts(),{mergeCalls:1,treeWrites:1});
});
test('no merge on missing acceptance, failed QA or base drift; no duplicate stage',async()=>{
 const f=fake(),pub=createProjectPublisher({token:f.token,fetcher:f.fetcher});
 const r=await pub.stage({scope,approvedDigest:digest,candidate});
 await assert.rejects(pub.release(r),/LIVE_ACCEPTANCE_GATE_NOT_CONFIGURED/);
 await assert.rejects(pub.stage({scope,approvedDigest:digest,candidate}),/CANDIDATE_BRANCH_EXISTS_RECONCILE/);
 const gated=createProjectPublisher({token:f.token,fetcher:f.fetcher,verifyAcceptance:accept});
 f.qaFail();await assert.rejects(gated.release(r),/INDEPENDENT_QA_NOT_PASS/);
 assert.equal(f.counts().mergeCalls,0);
 const b=fake(),p=createProjectPublisher({token:b.token,fetcher:b.fetcher,verifyAcceptance:accept}),r2=await p.stage({scope,approvedDigest:digest,candidate});b.drift();await assert.rejects(p.release(r2),/BASE_CHANGED_REVIEW_REQUIRED/);assert.equal(b.counts().mergeCalls,0);
});
