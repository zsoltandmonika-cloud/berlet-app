// Owner VM offline QA process. Run one pending job; never arm a pilot,
// infer, publish, or sign a complete acceptance record.
import {homedir} from 'node:os';
import {join} from 'node:path';
import {createCandidateObservationQueue} from './project-candidate-observation-queue.mjs';
import {createGitBaselineReader} from './project-m1-browser-baseline.mjs';
try{
 if(process.platform!=='linux'||process.getuid()===0||process.argv.length!==2)throw Error('OWNER_LOCAL_LINUX_REQUIRED');
 process.umask(0o077);
 const home=homedir(),queue=createCandidateObservationQueue({directory:join(home,'.local/state/sho-mc-candidate-observations'),readBlob:createGitBaselineReader({repo:join(home,'sho-mc-dynamic.jtRHhd')})});
 const next=queue.pending()[0];
 if(!next)console.log('CANDIDATE_OBSERVATION=IDLE');
 else{
  const {record,digest}=await queue.run(next);
  console.log('CANDIDATE_OBSERVATION='+JSON.stringify({requestId:next.requestId,phase:next.phase,candidateSha256:next.candidateSha256,status:record.status,findings:record.findings.length,reportSha256:digest,fullAcceptance:false,offlineOnly:true,releaseAuthorized:false,productionWrites:false}));
  if(record.status!=='PASS')process.exitCode=2;
 }
}catch(e){console.error('CANDIDATE_OBSERVATION=HOLD '+(/^[A-Z_]{1,100}$/.test(e?.message??'')?e.message:'OBSERVATION_UNAVAILABLE'));process.exitCode=1}
