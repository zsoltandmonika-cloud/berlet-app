// Production composition entrypoint. Installing code is not activation.
// The owner host must supply actual generation, QA, funding and device
// evidence sources. Missing dependencies cannot be replaced by fixtures.
import {homedir} from 'node:os';
import {join} from 'node:path';
import {createOracleAutonomousRuntime} from './project-autonomous-runtime.mjs';
import {createOracleWholeRelease} from './project-whole-release-runtime.mjs';
import {createRegistryReader,createPublicRepositoryReader,loadMachineKey} from './project-registry-reader.mjs';
import {createSignedAcceptanceReader} from './project-final-acceptance.mjs';
import {createAutonomyStack} from './project-autonomy-stack.mjs';
import {createOracleExecutionSources,loadSourcePublicKey} from './project-oracle-execution-sources.mjs';
const guard=(ok,code)=>{if(!ok)throw Error(code)};
export function createOracleIntegratedAutonomy({home=homedir(),execution,deviceKey,independentKey,activationEnabled=false,log}={}){
 guard(process.platform==='linux'&&process.getuid()!==0,'OWNER_LOCAL_LINUX_REQUIRED');
 guard(execution&&['readFunding','generateSource','readIndependentM2Qa','readHero','runWalletBrowserQa','readIndependentContinuationQa'].every(k=>typeof execution[k]==='function'),'LIVE_EXECUTION_SOURCES_REQUIRED');
 const stateRoot=join(home,'.local/state'),repo=join(home,'sho-mc-dynamic.jtRHhd');
 const readEvidence=createSignedAcceptanceReader({directory:join(stateRoot,'sho-mc-independent-acceptance'),deviceKey,independentKey});
 let release;
 const runtime=createOracleAutonomousRuntime({home,log,execution:{...execution,finalAcceptance:{stage:id=>release.stage(id),readStaged:id=>release.staged(id),readEvidence}}});
 const key=loadMachineKey(join(home,'.config/sho-mc-project-reader/identity.pem'));
 const {readTargetCommit}=createPublicRepositoryReader();
 release=createOracleWholeRelease({stateRoot,repo,readRegistry:createRegistryReader({key}),readVerifiedPlan:runtime.readVerifiedPlan,readMain:readTargetCommit,readFinalCandidate:runtime.readFinalCandidate,readIndependentEvidence:({requestId})=>runtime.readReleaseEvidence(requestId)});
 const stack=createAutonomyStack({directory:join(stateRoot,'sho-mc-autonomy-stack'),runtime,release,activationEnabled});
 return {runtime,release,stack,adapterStatus:runtime.adapterStatus};
}

export function createConfiguredOracleAutonomy({home=homedir(),activationEnabled=false,log}={}){
 const root=join(home,'.config/sho-mc-independent-sources');
 const fundingKey=loadSourcePublicKey(join(root,'funding.pub.pem')),qaKey=loadSourcePublicKey(join(root,'candidate-qa.pub.pem')),deviceKey=loadSourcePublicKey(join(root,'device-uat.pub.pem')),independentKey=loadSourcePublicKey(join(root,'release-qa.pub.pem'));
 guard(new Set([fundingKey,qaKey,deviceKey,independentKey].map(k=>k.export({type:'spki',format:'der'}).toString('base64'))).size===4,'DISTINCT_LIVE_SOURCE_KEYS_REQUIRED');
 // Read current binding through the existing read-only registry and reconciliation gate.
 const preflight=createOracleAutonomousRuntime({home,log});
 const execution=createOracleExecutionSources({home,fundingKey,qaKey,readCurrentBinding:id=>preflight.check(id)});
 return {...createOracleIntegratedAutonomy({home,execution,deviceKey,independentKey,activationEnabled,log}),execution};
}
