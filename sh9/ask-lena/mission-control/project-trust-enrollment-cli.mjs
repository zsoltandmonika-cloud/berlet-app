// Owner-local trust inventory and enrollment of independently supplied public keys.
import {homedir} from 'node:os';
import {join} from 'node:path';
import {createOracleAutonomousRuntime} from './project-autonomous-runtime.mjs';
import {readTrustEnrollment,enrollPublicSources,readTrustManifest} from './project-trust-enrollment.mjs';
try{
 if(process.platform!=='linux'||process.getuid()===0)throw Error('OWNER_LOCAL_LINUX_REQUIRED');
 process.umask(0o077);
 const home=homedir(),dir=join(home,'.config/sho-mc-independent-sources'),args=process.argv.slice(2);
 if(args.length===1&&args[0]==='status')console.log('TRUST_ENROLLMENT='+JSON.stringify(readTrustEnrollment(dir)));
 else if(args.length===3&&args[0]==='enroll'){
  const runtime=createOracleAutonomousRuntime({home});
  if(runtime.status().some(s=>!['not-armed','paused'].includes(s.state)||s.operationActive))throw Error('PROJECT_NOT_SUSPENDED');
  const result=enrollPublicSources({directory:dir,manifest:readTrustManifest(args[1]),expectedManifestSha256:args[2]});
  console.log('TRUST_ENROLLMENT='+JSON.stringify(result));
 }else throw Error('INVALID_TRUST_COMMAND');
 console.log('PRIVATE_KEYS_CREATED=NO PRODUCER_OPERATION_VERIFIED=NO AI_CALLS=NOT_STARTED PRODUCTION_WRITES=NO ACTIVATION=DISABLED');
}catch(e){console.error('TRUST_ENROLLMENT=HOLD '+(/^[A-Z_]{1,100}$/.test(e?.message??'')?e.message:'TRUST_ENROLLMENT_UNAVAILABLE'));process.exitCode=1}
