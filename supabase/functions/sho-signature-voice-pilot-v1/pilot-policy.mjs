export function validatePilotRequest(x){
 if(!x||typeof x!=='object'||Array.isArray(x)||Object.keys(x).length!==2||x.profile!=='z'||!['status','audition'].includes(x.action))throw Error('invalid_request');
 return {profile:'z',action:x.action};
}
export function creditGate(x,now){
 const fresh=Date.parse(x?.checkedAt||'');
 if(x?.creditStatus!=='ESTIMATED'||!Number.isSafeInteger(x?.estimatedRemainingNano)||!Number.isFinite(now)||!Number.isFinite(fresh)||Math.abs(now-fresh)>600000)return {allowed:false,reason:'credit_unconfirmed'};
 if(x.estimatedRemainingNano<250000000)return {allowed:false,reason:'credit_reserve_insufficient'};
 return {allowed:true,reason:'one_shot_reserve_pass'};
}
