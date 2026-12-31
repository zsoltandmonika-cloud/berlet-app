// Review-only composition boundary for a future authenticated Oracle POST.
// No HTTP listener, default activation, mailbox credentials or browser policy.
// The normal runtime must supply auth, selected-message reads, real consent,
// privacy proof, durable replay admission and global route coverage.
import {createSelectedReplyContext} from './selected-reply-context.mjs';
import {createReplyGrantAuthority} from './reply-grant-authority.mjs';
import {createSmartReplyService} from './smart-reply-service.mjs';
import {createSharedTaskCoordinator} from './controller.mjs';
import {createExistingPoolDraftWorker} from './existing-pool-draft-worker.mjs';
const no=code=>Object.freeze({ok:false,code});
const exact=(x,keys)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k));
export function createConnectOneSmartAnswer({enabled=false,authorizeProfile,snapshot,getPolicy,contextKey,
 rpc,fetcher,globalAdmissionReady,claimGesture,inertDocument}={}){
 const ready=enabled===true&&[authorizeProfile,snapshot,getPolicy,rpc,fetcher,globalAdmissionReady,claimGesture].every(x=>typeof x==='function')&&!!contextKey;
 return async function answer({session,body,signal}={}){
  if(!ready)return no('unavailable');
  if(!(signal instanceof AbortSignal)||signal.aborted)return no('cancelled');
  if(!exact(body,['selection','request','deadline'])||!Number.isSafeInteger(body.deadline)||
    body.deadline<=Date.now()||body.deadline>Date.now()+15000)return no('invalid_request');
  // Server readiness must be proven, not inferred from client flags.
  try{if(await globalAdmissionReady()!==true)return no('unavailable')}catch{return no('unavailable')}
  const bounded=AbortSignal.any([signal,AbortSignal.timeout(Math.max(0,body.deadline-Date.now()))]);
  const ctx=await createSelectedReplyContext({session,selection:body.selection,request:body.request,deadline:body.deadline,
    authorizeProfile,snapshot,getPolicy,contextKey,signal:bounded,inertDocument});
  if(!ctx||bounded.aborted)return no('denied');
  // Durable per-session gesture claim must reject replay, including after the
  // short grant expires. No raw mail or recipient data enters this RPC.
  try{
   if(await claimGesture(Object.freeze({...ctx.base}))!==true)return no('denied');
  }catch{return no('denied')}
  const authority=createReplyGrantAuthority({rpc,verifyContext:ctx.verifyContext,billingMode:'existing_pool'});
  const grant=await authority.issue(ctx.base);
  if(!grant.allowed||bounded.aborted)return no('denied');
  const service=createSmartReplyService({coordinator:createSharedTaskCoordinator(rpc),authority,
    generateDraft:createExistingPoolDraftWorker({identity:ctx.identity,rpc,verifyContext:ctx.verifyContext,fetcher}),
    verifyRequest:ctx.verifyRequest,billingMode:'existing_pool'});
  return service({identity:ctx.identity,grantId:grant.grantId,deadline:ctx.base.deadline,request:ctx.request,signal:bounded});
 };
}
