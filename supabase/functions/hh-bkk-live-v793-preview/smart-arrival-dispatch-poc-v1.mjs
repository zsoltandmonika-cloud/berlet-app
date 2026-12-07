import {pilotScope,arrivalPayload} from './arrival-tram-pilot-scope-v1.mjs';
// Internal one-shot 260 pilot delivery orchestration. NOT a public endpoint.
// Real persistence, authorization and web-push transport adapters are mandatory; none are mocked in production.
export async function dispatchArrival({activation,event,now,authorize,claim,send,record}){
 const uuid=x=>typeof x==="string"&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(x);
 // A caller must be the trusted scheduler, never a browser request.
 if(!activation||activation.enabled!==true||!["zsolt","monika"].includes(activation.profile)||
 !uuid(activation.id)||!uuid(activation.userId)||!uuid(activation.deviceId)||
 !Number.isSafeInteger(now)||!Number.isSafeInteger(activation.armedAt)||
 !Number.isSafeInteger(activation.expiresAt)||now<activation.armedAt||now>=activation.expiresAt||
 !pilotScope(activation,now)||
 !event||event.ruleId!==activation.id||event.stopId!==activation.stopId||
 !["approaching","arrived"].includes(event.type)||(activation.trigger==="arrival"&&event.type!=="arrived")||!Number.isSafeInteger(event.observedMs)||
 event.observedMs<activation.armedAt||event.observedMs>now||now-event.observedMs>30000||
 typeof event.key!=="string"||!event.key||event.key.length>1000)return {status:"rejected"};
 // Authorize resolves only the exact active, profile-owned device. No broadcast.
 if(!await authorize(activation))return {status:"unauthorized"};
 const expiresAt=Math.min(now+60000,activation.expiresAt,event.observedMs+60000);
 if(expiresAt<=now)return {status:"expired"};
 // Durable claim is a transactional unique activation + outbox insert;
 // it must return null if already claimed or disabled in the same transaction.
 const claimed=await claim(activation,event,expiresAt);
 if(!claimed)return {status:"already-claimed"};
 if(!uuid(claimed.id)||(activation.watchRuleId&&claimed.id===activation.id))return {status:"claim-invalid"};
 // Transport must recheck authorization/expiry immediately before sending.
 const payload=arrivalPayload(activation,claimed.id,expiresAt);
 let outcome;
 try{outcome=await send(activation.watchRuleId?{...activation,id:claimed.id,watchId:activation.id}:activation,payload)}catch(_){outcome="uncertain"}
 const status=["provider-accepted","revoked","expired","failed","uncertain"].includes(outcome)?outcome:"uncertain";
 await record(claimed.id,status);
 return {status};
}
