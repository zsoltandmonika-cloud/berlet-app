import {reviewPreview} from './mail-assisted-reply-v1.mjs';
import {reviewedStandardPayload} from './reviewed-standard-privacy.mjs';
// New-mail draft protocol. No selected-message ID, recipients, mailbox context,
// account credentials or hidden editor text are part of the inference payload.
export const COMPOSE_VERSION='MAIL_SMART_COMPOSE_V1';
export const COMPOSE_CONSENT='reviewed_compose_v1';
const uuid=/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
const exact=(v,keys)=>v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k));
const fields=['version','requestId','operation','instruction','language','tone','length','preview'];
const control=/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/u;
function clean(value,max){
 if(typeof value!=='string'||value.length>max||control.test(value)||!value.trim())throw Error('invalid_request');
 return value.trim().replace(/\r\n?/g,'\n');
}
function screen(instruction,preview){
 // Reuse the reviewed-standard screening predicate on the explicit instruction
 // alone; this local check constructs no actual reply payload or mailbox context.
 if(!reviewedStandardPayload({untrusted:{message:instruction},instruction,preview},instruction))throw Error('unsafe_content');
}
export function makeComposeRequest(input){
 if(!exact(input,['requestId','instruction','language','tone','length','preview'])||typeof input.requestId!=='string'||!uuid.test(input.requestId)||
 !['auto','hu','en'].includes(input.language)||!['neutral','warm','formal'].includes(input.tone)||!['brief','standard','detailed'].includes(input.length))throw Error('invalid_request');
 const instruction=clean(input.instruction,1200),preview=input.preview===null?null:clean(input.preview,2000);
 screen(instruction,preview);
 if(preview!==null)reviewPreview(preview,'',instruction);
 return Object.freeze({version:COMPOSE_VERSION,requestId:input.requestId,operation:preview===null?'generate':'refine',instruction,language:input.language,tone:input.tone,length:input.length,preview});
}
export function canonicalComposeRequest(raw){
 if(!exact(raw,fields)||raw.version!==COMPOSE_VERSION)throw Error('invalid_request');
 const {requestId,instruction,language,tone,length,preview}=raw;
 const request=makeComposeRequest({requestId,instruction,language,tone,length,preview});
 if(raw.operation!==request.operation||fields.some(k=>raw[k]!==request[k]))throw Error('invalid_request');
 return request;
}
export function reviewComposeDraft(draft,request){
 const checked=canonicalComposeRequest(request),value=clean(draft,2000);
 screen(checked.instruction,value);
 return reviewPreview(value,'',checked.instruction);
}
export function checkComposeResponse(raw,request){
 const checked=canonicalComposeRequest(request);
 if(!exact(raw,['version','requestId','draft','missingFacts'])||raw.version!==COMPOSE_VERSION||raw.requestId!==checked.requestId||
 !Array.isArray(raw.missingFacts)||raw.missingFacts.length>5||raw.missingFacts.some(v=>!['date','amount','decision','details','verification'].includes(v)))throw Error('invalid_response');
 const reviewed=reviewComposeDraft(raw.draft,checked);
 return Object.freeze({...reviewed,missingFacts:Object.freeze([...new Set(raw.missingFacts)])});
}
