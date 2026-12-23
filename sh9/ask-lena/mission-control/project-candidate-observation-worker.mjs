// Network-denied owner VM offline QA process. No inference, publishing or
// full-acceptance signatures. Explicit paths permit a private service HOME.
import {homedir} from 'node:os';
import {join} from 'node:path';
import {createRequire} from 'node:module';
import {createCandidateObservationQueue} from './project-candidate-observation-queue.mjs';
import {createGitBaselineReader} from './project-m1-browser-baseline.mjs';
try{
 const smoke=process.argv.length===3&&process.argv[2]==='--smoke';
 if(process.platform!=='linux'||process.getuid()===0||(!smoke&&process.argv.length!==2))throw Error('OWNER_LOCAL_LINUX_REQUIRED');
 process.umask(0o077);
 const home=homedir(),directory=process.env.SHO_QA_STATE_ROOT??join(home,'.local/state/sho-mc-candidate-observations'),repo=process.env.SHO_QA_GIT_REPO??join(home,'sho-mc-dynamic.jtRHhd');
 const queue=createCandidateObservationQueue({directory,readBlob:createGitBaselineReader({repo})});
 if(smoke){
  const require=createRequire(import.meta.url),{chromium}=require('playwright');
  const browser=await chromium.launch({headless:true,args:['--disable-background-networking','--disable-sync','--no-pings']});
  try{
   const ctx=await browser.newContext({serviceWorkers:'block',acceptDownloads:false});
   try{
    if(typeof ctx.routeWebSocket!=='function')throw Error('WEBSOCKET_ISOLATION_UNAVAILABLE');
    await ctx.routeWebSocket('**/*',ws=>ws.close());
    let blocked=0;
    await ctx.route('**/*',async r=>{
     if(r.request().url()==='https://sho-worker-smoke.invalid/')return r.fulfill({status:200,contentType:'text/html',body:'<!doctype html><title>SHO QA</title><main id="smoke">ready</main>'});
     blocked++;return r.abort();
    });
    const page=await ctx.newPage();await page.goto('https://sho-worker-smoke.invalid/');
    if(await page.title()!=='SHO QA'||await page.locator('#smoke').textContent()!=='ready')throw Error('QA_BROWSER_SMOKE_FAILED');
    const denied=await page.evaluate(async()=>{try{await fetch('https://denied-smoke.invalid/');return false}catch{return true}});
    if(!denied||blocked!==1)throw Error('QA_BROWSER_ROUTE_ISOLATION_FAILED');
   }finally{await ctx.close()}
  }finally{await browser.close()}
  console.log('CANDIDATE_OBSERVATION_SMOKE=PASS CHROMIUM=REAL ROUTE_ISOLATION=PASS');
 }else{
  const next=queue.pending()[0];
  if(!next)console.log('CANDIDATE_OBSERVATION=IDLE');
  else{
   const {record,digest}=await queue.run(next);
   console.log('CANDIDATE_OBSERVATION='+JSON.stringify({requestId:next.requestId,phase:next.phase,candidateSha256:next.candidateSha256,status:record.status,findings:record.findings.length,reportSha256:digest,fullAcceptance:false,offlineOnly:true,releaseAuthorized:false,productionWrites:false}));
   if(record.status!=='PASS')process.exitCode=2;
  }
 }
}catch(e){console.error('CANDIDATE_OBSERVATION=HOLD '+(/^[A-Z_]{1,100}$/.test(e?.message??'')?e.message:'OBSERVATION_UNAVAILABLE'));process.exitCode=1}
