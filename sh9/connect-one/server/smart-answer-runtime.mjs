// Oracle runtime integration, no implicit activation and no credential loading.
// Production startup intentionally supplies no AI adapter until release gates pass.
import {createSmartAnswerHttp} from '../../ask-lena/shared-task/smart-answer-http.mjs';
import {createConnectOneSmartAnswer} from '../../ask-lena/shared-task/connect-one-smart-answer.mjs';
import {createReplyGestureClaim} from '../../ask-lena/shared-task/reply-gesture-claim.mjs';
export function mountSmartAnswer({existingHandler,allowedOrigin,rateLimit,service,authorizeProfile,serverOptions=null}){
 if(serverOptions?.enabled===true&&serverOptions.privacyMode==='reviewed_standard'&&typeof serverOptions.relayAnswer==='function')return createSmartAnswerHttp({enabled:true,allowedOrigin,rateLimit,answer:serverOptions.relayAnswer,existingHandler,privacyMode:'reviewed_standard'});
 const enabled=serverOptions?.enabled===true&&typeof service?.snapshot==='function'&&typeof authorizeProfile==='function'&&
 ['rpc','fetcher','getPolicy','globalAdmissionReady'].every(k=>typeof serverOptions[k]==='function')&&
 !!serverOptions.contextKey&&typeof serverOptions.inertDocument?.createElement==='function';
 const answer=enabled?createConnectOneSmartAnswer({enabled:true,authorizeProfile,
 snapshot:args=>service.snapshot(args),getPolicy:serverOptions.getPolicy,contextKey:serverOptions.contextKey,
 rpc:serverOptions.rpc,fetcher:serverOptions.fetcher,globalAdmissionReady:serverOptions.globalAdmissionReady,
 claimGesture:createReplyGestureClaim({rpc:serverOptions.rpc}),inertDocument:serverOptions.inertDocument}):undefined;
 return createSmartAnswerHttp({enabled,allowedOrigin,rateLimit,answer,existingHandler});
}
