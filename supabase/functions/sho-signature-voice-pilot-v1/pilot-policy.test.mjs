import test from 'node:test';
import assert from 'node:assert/strict';
import {validatePilotRequest,creditGate} from './pilot-policy.mjs';
const now=Date.now(),credit={creditStatus:'ESTIMATED',checkedAt:new Date(now).toISOString(),estimatedRemainingNano:250000000};
test('only explicit Zsolt pilot request; no arbitrary voice, text, profile',()=>{
 assert.deepEqual(validatePilotRequest({profile:'z',action:'audition'}),{profile:'z',action:'audition'});
 for(const x of [{profile:'m',action:'audition'},{profile:'z',action:'audition',voice:'other'},{profile:'z',action:'generate'},null])assert.throws(()=>validatePilotRequest(x));
});
test('fresh existing ledger reserve, fail closed on missing or stale balance',()=>{
 assert.equal(creditGate(credit,now).allowed,true);
 for(const x of [{...credit,estimatedRemainingNano:249999999},{...credit,checkedAt:new Date(now-600001).toISOString()},{...credit,creditStatus:'UNAVAILABLE'},null])assert.equal(creditGate(x,now).allowed,false);
});
