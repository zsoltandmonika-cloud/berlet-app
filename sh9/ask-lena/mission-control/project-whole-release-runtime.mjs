// Production composition requires a trusted server-side evidence reader.
// No browser-provided evidence, credentials, or implicit activation.
import {join} from 'node:path';
import {createWholeProjectTransaction} from './project-whole-release-transaction.mjs';
import {createOracleGitRelease} from './project-whole-release-git.mjs';
import {createPagesReleaseObserver} from './project-whole-release-pages.mjs';
export function createOracleWholeRelease({stateRoot,repo,readInputs}){
 if(typeof readInputs!=='function')throw Error('TRUSTED_RELEASE_INPUTS_REQUIRED');
 const readReceipt=async id=>(await readInputs(id)).receipt;
 const git=createOracleGitRelease({repo,readReceipt,readRollbackCommit:async id=>(await readInputs(id)).evidence.rollback.commit});
 return createWholeProjectTransaction({directory:join(stateRoot,'sho-mc-whole-release'),readInputs,readMain:git.readMain,mergeExact:git.mergeExact,restoreExact:git.restoreExact,observeDeployment:createPagesReleaseObserver({readReceipt})});
}
