// Server-only Connect One adapter. Existing authorizeProfile + snapshot are
// the source of truth. No client-supplied digest, body or recipient can authorize
// a different request. No default provider privacy policy or HMAC key.
import {makeRequest,openedText,VERSION} from '../../connect-one/mail-assisted-reply-v1.mjs';
import {requiredReplyPolicy,matchesReplyPolicy} from '../../connect-one/mail-reply-policy.mjs';
import {REVIEWED_STANDARD,REVIEWED_CONSENT,reviewedStandardPayload} from '../../connect-one/reviewed-standard-privacy.mjs';
import {validMailFolder} from '../../connect-one/mail-folders.mjs';
import {validGraphMessageId} from '../../connect-one/mail-detail.mjs';
import {validGmailMessageId} from '../../connect-one/gmail-detail.mjs';
const uuid=/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
const isId=x=>typeof x==='string'&&uuid.test(x);
const email=x=>typeof x==='string'&&x.length<=254&&/^[^\s@<>;,]+@[^\s@<>;,]+\.[^\s@<>;,]+$/.test(x);
const deny=()=>Object.freeze({allowed:false});
const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
function canonical(r){
 if(!r||r.version!==VERSION||!isId(r.requestId))throw Error('invalid_request');
 const q=makeRequest({requestId:r.requestId,message:r.untrusted?.message,instruction:r.instruction,language:r.language,tone:r.tone,length:r.length,preview:r.preview});
 if(q.operation!==r.operation)throw Error('invalid_request');
 return q;
}
export async function createSelectedReplyContext({session,selection,request:raw,deadline,
 authorizeProfile,snapshot,getPolicy,contextKey,signal,inertDocument,privacyMode='zero_data_retention',privacyConsent,diagnostic=()=>{}}={}){
 const fail=stage=>{try{diagnostic(stage)}catch{}return null};
 const reviewed=privacyMode===REVIEWED_STANDARD;
 if(!['zero_data_retention',REVIEWED_STANDARD].includes(privacyMode)||reviewed&&privacyConsent!==REVIEWED_CONSENT||!reviewed&&privacyConsent!==undefined)return fail('consent');
 if(typeof authorizeProfile!=='function'||typeof snapshot!=='function'||typeof getPolicy!=='function'||
   !(signal instanceof AbortSignal)||signal.aborted||!Number.isSafeInteger(deadline)||
   deadline<=Date.now()||deadline>Date.now()+15000||contextKey?.type!=='secret'||
   contextKey.algorithm?.name!=='HMAC'||contextKey.algorithm?.hash?.name!=='SHA-256'||
   contextKey.algorithm?.length<256||contextKey.extractable!==false||!contextKey.usages?.includes('sign'))return fail('initial_config_or_deadline');
 const selected=selection;
 if(!selected||!['z','m'].includes(selected.profile)||!['gmail','outlook','m365'].includes(selected.provider)||
  !isId(selected.connectionId)||!email(selected.sender)||!Array.isArray(selected.targets)||
  !selected.targets.length||selected.targets.length>50||!selected.targets.every(email)||
  (selected.provider==='gmail'?selected.folder!==undefined||!validGmailMessageId(selected.messageId):
   !validGraphMessageId(selected.messageId)||!validMailFolder(selected.folder)||selected.folder==='drafts'))return fail('selection');
 const scope=Object.freeze({profile:selected.profile,provider:selected.provider,connectionId:selected.connectionId,
  messageId:selected.messageId,folder:selected.folder,sender:selected.sender,targets:Object.freeze([...selected.targets])});
 const profile=scope.profile==='z'?'zsolt':'monika',required=requiredReplyPolicy('existing_pool','server',privacyMode);
 const alive=()=>!signal.aborted&&Date.now()<deadline;
 let request,identity;
 try{
  request=canonical(raw);
  const a=await authorizeProfile(session,scope.profile);
  if(!isId(a?.id)||!isId(a?.sessionId)||!alive())return fail(alive()?'identity':'deadline_identity');
  identity=Object.freeze({ownerId:a.id,sessionId:a.sessionId,profile});
 }catch{return fail('canonical_or_identity')}
 // A trusted owner/profile consent + provider privacy verifier is mandatory.
 // It must attest actual project/account ZDR for this endpoint/model, not a
 // config flag or store:false. The proof stays server-side.
 async function freshPolicy(){
  if(!alive())return null;
  try{
   const a=await authorizeProfile(session,scope.profile);
   if(a?.id!==identity.ownerId||a?.sessionId!==identity.sessionId||!alive())return null;
   const p=await getPolicy(identity);
   if(p?.allowed!==true||!Object.hasOwn(p,'allowed')||!matchesReplyPolicy(p.policy,required)||
     p.providerPrivacy?.verified!==true||p.providerPrivacy.mode!==(reviewed?'standard':'zero_data_retention')||
     (reviewed&&(p.providerPrivacy.store!==false||p.providerPrivacy.maxAbuseMonitoringDays!==30||p.reviewedStandardAllowed!==true))||
     p.providerPrivacy.endpoint!=='/v1/responses'||p.providerPrivacy.model!=='gpt-6-luna'||
     p.providerPrivacy.ownerId!==identity.ownerId||!alive())return null;
   return required;
  }catch{return null}
 }
 if(!await freshPolicy())return fail(alive()?'initial_policy':'deadline_initial_policy'); // no mailbox read before consent/privacy
 const accountKey=JSON.stringify([scope.profile,scope.provider,scope.connectionId]);
 const args={session,profile:scope.profile,provider:scope.provider,connectionId:scope.connectionId,signal};
 const source={...args,messageId:scope.messageId,folder:scope.folder};
 try{
  // Exactly the same server operations as normal reply; no attachments/history.
  // Each snapshot takes a connection row lock and reauthorizes through the
  // same two-connection pg pool. Parallel reads can exhaust both connections
  // while one holder needs another connection for its live-session check.
  // Serialize only these three reads; preserve all account/context checks.
  let stage='mail_detail';
  const read=async(kind,input)=>{
   stage=kind;
   if(!alive())throw Error('request_aborted');
   try{return await snapshot({...input,kind})}catch(e){
    const code=e?.code==='55P03'?'lock_timeout':e?.code==='57014'?'statement_timeout':e?.message;
    const safe=['lock_timeout','statement_timeout','unauthorized_profile','mail_write_consent_required','mail_write_disabled','reauthentication_required','provider_permission_denied','mail_identity_unavailable','mail_reply_target_unavailable','connection_not_found','request_aborted','invalid_mail_folder','invalid_message_response','message_text_unavailable'].includes(code)?code:'other';
    try{diagnostic('snapshot_'+stage+'_'+safe)}catch{}throw e;
   }
  };
  const detail=await read('mail-detail',source);
  const account=await read('mail-identity',args);
  const targets=await read('reply-target',source);
  if(![detail,account,targets].every(v=>v?.profile===scope.profile&&v.accountKey===accountKey)||
   detail.kind!=='mail-detail'||account.kind!=='mail-identity'||targets.kind!=='reply-target'||
   detail.detail?.id!==scope.messageId||targets.messageId!==scope.messageId||
   detail.folder!==scope.folder||targets.folder!==scope.folder||
   account.capabilities?.send!==true||account.address!==scope.sender||!equal(targets.targets,scope.targets)||
   detail.detail.bodyTruncated!==false)return fail(alive()?'snapshot_binding':'deadline_snapshot_binding');
  // HTML needs an independently tested inert server DOM implementation.
  // Never guess or trust the client-extracted text when it is unavailable.
  if(detail.detail.bodyFormat==='html'&&!inertDocument)return fail('html_parser_missing');
  let opened;
  try{opened=openedText(detail.detail,inertDocument)}catch(e){try{diagnostic('extract_'+(e?.message==='invalid_text'?'invalid_text':'other'))}catch{}throw e}
  if(reviewed?!reviewedStandardPayload(request,opened):opened!==request.untrusted.message)return fail('excerpt_validation');
  if(!await freshPolicy())return fail(alive()?'post_snapshot_policy':'deadline_post_snapshot_policy');
 }catch{return fail(alive()?'snapshot_or_extract_exception':'deadline_snapshot_exception')}
 const base=Object.freeze({...identity,deadline,requestId:request.requestId,operation:request.operation,version:VERSION});
 const material=JSON.stringify(['SHO_REPLY_CONTEXT_V1',privacyMode,privacyConsent??null,base,scope,request]);
 let tag;
 try{
  const bytes=await crypto.subtle.sign('HMAC',contextKey,new TextEncoder().encode(material));
  tag=Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('');
 }catch{return fail('context_tag')}
 const sameBinding=b=>!!b&&Object.keys(base).every(k=>Object.hasOwn(b,k)&&b[k]===base[k]);
 async function verifyRequest(r,b){
  try{return sameBinding(b)&&equal(canonical(r),request)&&!!await freshPolicy()}catch{return false}
 }
 async function verifyContext(b){
  if(b!==undefined&&!sameBinding(b))return deny();
  const policy=await freshPolicy();
  return policy?Object.freeze({allowed:true,policy,contextTag:tag}):deny();
 }
 // Freshly constructed for each HTTP request; a grant issued in another isolate
 // must yield the same keyed tag in the durable grant store or fail.
 return Object.freeze({identity,request,base,verifyRequest,verifyContext});
}
