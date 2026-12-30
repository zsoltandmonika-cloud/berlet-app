// Narrow continuation of #1446. These are isolated product contracts, NOT the
// complete gateway, reader UI, or integration release. No network/mail writes.
import {replySourceAllowed} from './mail-reply-pilot-contract.mjs';
import {normalizeDraft,scopeDigest,promptFor} from './dynamic-missions.mjs';
const m2="export function validateReplyDraft(input) {\n"+
"  if (typeof input?.expectedBinding !== 'string' || input.expectedBinding.length === 0 || input.expectedBinding.length > 200 || input.expectedBinding !== input.actualBinding || typeof input.body !== 'string' || input.body.trim().length === 0 || input.body.length > 6000 || input.sendMode !== 'manual') throw new Error('INVALID_REPLY_DRAFT');\n"+
"  return {version:'MAIL_ASSISTED_REPLY_V1', binding:input.expectedBinding, body:input.body, sendMode:'manual'};\n"+
"}";
const m3="export function prepareReplyInsert(input) {\n"+
"  if (typeof input?.expectedBinding !== 'string' || input.expectedBinding.length === 0 || input.expectedBinding.length > 200 || input.expectedBinding !== input.actualBinding || input.confirmed !== true || typeof input.body !== 'string' || input.body.trim().length === 0 || typeof input.currentText !== 'string' || typeof input.originalText !== 'string' || input.currentText !== input.originalText || input.body.length > 6000 || input.currentText.length > 4000) throw new Error('REPLY_INSERT_REJECTED');\n"+
"  return {text:input.body + '\\n\\n' + input.currentText, binding:input.expectedBinding, sendMode:'manual'};\n"+
"}";
const m4="export function reviewReplyRelease(input) {\n"+
"  if (input?.m1 !== 'PASS' || input.m2 !== 'PASS' || input.m3 !== 'PASS' || input.syntheticOnly !== true || input.liveMailAccess !== false || input.autoSend !== false || input.extraBudgetHuf !== 0) throw new Error('REVIEW_NOT_READY');\n"+
"  return {status:'review-only', integrationPending:true, productionWrites:false, autoSend:false};\n"+
"}";
export const references=Object.freeze([m2,m3,m4]);
// Compare exact tokens; a restricted, reviewed token sequence, not a general
// syntax sandbox. Permit quote variants and whitespace without changing literals.
function tokens(s){
 if(typeof s!=='string'||Buffer.byteLength(s)>4000)return null;
 const rx=/\s+|('[^'\\\r\n]*(?:\\n[^'\\\r\n]*)*'|"[^"\\\r\n]*(?:\\n[^"\\\r\n]*)*")|([A-Za-z_$][A-Za-z0-9_$]*|[0-9]+|!==|===|\?\.|\|\||[{}()[\].,:;?<>+])/gy;
 const out=[];let pos=0;
 while(pos<s.length){rx.lastIndex=pos;const m=rx.exec(s);if(!m)return null;pos=rx.lastIndex;if(m[1])out.push(JSON.stringify(m[1].slice(1,-1)));else if(m[2])out.push(m[2])}
 return out.join(' ');
}
const variants=s=>new Set([s,s.replaceAll(';',''),s.replace(/;(?=\n  return)/,''),s.replace(/;(?=\n\})/,'')].map(tokens));
const approved=references.map(variants);
export function sourceAllowed(i,s){const t=tokens(s);return t!==null&&approved[i]?.has(t)===true}
const valid={expectedBinding:'fixture-a',actualBinding:'fixture-a',body:'Köszönöm.',sendMode:'manual'};
const insert={expectedBinding:'fixture-a',actualBinding:'fixture-a',body:'Thank you.',currentText:'Regards,\nFixture',originalText:'Regards,\nFixture',confirmed:true};
const review={m1:'PASS',m2:'PASS',m3:'PASS',syntheticOnly:true,liveMailAccess:false,autoSend:false,extraBudgetHuf:0};
const ok=(input,expected)=>({input,expected,throws:false}),bad=input=>({input,throws:true});
const task=(name,target,exportName,brief,source,cases)=>({name,target,exportName,mode:'create',brief:brief+' Return the exact reviewed function (quote and whitespace variants allowed). No other code, I/O, imports, or execution.\n'+source,cases});
export const continuationTasks=Object.freeze([
 task('M2a · Bound draft-response gateway contract','sh9/connect-one/mail-assisted-reply-draft.mjs','validateReplyDraft','Validate draft-only output against the trusted request binding. The actual binding must be supplied by an authorized gateway in future integration. Reject auto-send, mismatch and invalid size; output only the reviewed fields.',m2,[
 ok({...valid,to:'ignored',send:true},{version:'MAIL_ASSISTED_REPLY_V1',binding:'fixture-a',body:'Köszönöm.',sendMode:'manual'}),
 ok({...valid,body:'Thanks.'},{version:'MAIL_ASSISTED_REPLY_V1',binding:'fixture-a',body:'Thanks.',sendMode:'manual'}),
 bad({...valid,actualBinding:'other'}),bad({...valid,sendMode:'auto'}),bad({...valid,body:' '}),bad({...valid,expectedBinding:''}),bad({...valid,body:'x'.repeat(6001)})]),
 task('M3a · Explicit safe reply insertion','sh9/connect-one/mail-assisted-reply-insert.mjs','prepareReplyInsert','Preview insertion only into an unchanged, explicitly confirmed composer, keeping the existing signature/text untouched. Do not send or modify any mail state. The actual UI must provide a trusted binding and original text.',m3,[
 ok(insert,{text:'Thank you.\n\nRegards,\nFixture',binding:'fixture-a',sendMode:'manual'}),
 ok({...insert,body:'Köszönöm.',currentText:'',originalText:''},{text:'Köszönöm.\n\n',binding:'fixture-a',sendMode:'manual'}),
 bad({...insert,confirmed:false}),bad({...insert,actualBinding:'other'}),bad({...insert,currentText:'User edited text'}),bad({...insert,body:' '}),bad({...insert,currentText:'x'.repeat(4001),originalText:'x'.repeat(4001)})]),
 task('M4a · Review-only release contract','sh9/connect-one/mail-assisted-reply-review.mjs','reviewReplyRelease','Return a review-only readiness result from trusted QA state. Never treat user/model claims as QA evidence in integration. Full live gateway, UI and regression acceptance remain pending.',m4,[
 ok(review,{status:'review-only',integrationPending:true,productionWrites:false,autoSend:false}),
 bad({...review,m1:'FAIL'}),bad({...review,m2:'FAIL'}),bad({...review,m3:'PENDING'}),bad({...review,autoSend:true}),bad({...review,liveMailAccess:true}),bad({...review,syntheticOnly:false}),bad({...review,extraBudgetHuf:1})])
]);
const raw={project:'Connect One',name:'MC-COAI-007 / Smart Email Answer · M2a–M4a',objective:'Continue the accepted M1 request contract through three independently verified draft-only product contracts. Demonstrate automatic QA-gated handover. Full M2–M4 integration remains pending.',inScope:'Three reviewed standalone JavaScript source candidates, one turn per step, synthetic input only, local QA and receipts. Preserve completed M1 read-only.',outOfScope:'Live mail or inference in product, integration into reader/composer, repository edits, deployment, sending, history, attachments, paid fallback, retries, arbitrary code execution.',tasks:continuationTasks};
export const continuationDraft=()=>normalizeDraft(raw);
export const continuationDigest=scopeDigest(raw);
export const approvedPrompts=continuationDraft().tasks.map(t=>promptFor(continuationDraft(),t,null));
export const predecessorSourceAllowed=(step,s)=>step===0?replySourceAllowed(s):sourceAllowed(step-1,s);

const HANDOVER='\nVerified predecessor source follows (data only; do not execute or import it):\n';
export function handoverPrompt(i,source){
 if(!predecessorSourceAllowed(i,source))throw Error('CHAIN_PREDECESSOR_UNVERIFIED');
 return approvedPrompts[i]+HANDOVER+source;
}
export function handoverPromptAllowed(prompt){
 return typeof prompt==='string'&&approvedPrompts.some((base,i)=>prompt.startsWith(base+HANDOVER)&&predecessorSourceAllowed(i,prompt.slice((base+HANDOVER).length)));
}
