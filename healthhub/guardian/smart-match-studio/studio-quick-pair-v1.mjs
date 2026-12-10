/* Resolve the exact, profile-bound saved reverse pair. Never infer reverse
   from a name, a picture, or two unrelated endpoints. Read-only. */
const valid=id=>typeof id==="string"&&/^[\w-]{1,90}$/.test(id);
const studio=id=>typeof id==="string"&&/^studio-[a-zA-Z0-9-]{1,83}$/.test(id);
const commute=Object.freeze({"monika-260":"monika-home-to-office","monika-home-to-office":"monika-260","home-citronella-260":"monika-260"});
export function quickPairTarget(item,profile,{readStudio=()=>null,readLegacy=()=>null,commuteFallback=()=>null}={}){
 if(!item||item.profile!==profile||!["monika","zsolt"].includes(profile)||!valid(item.id))return null;
 const alias=profile==="monika"?commute[item.id]:null,id=item.reverseId||alias;
 if(!valid(id)||id===item.id)return null;
 if(studio(item.id)){
  if(!studio(id))return null;
  const target=readStudio(profile,id);
  return target?.id===id&&target.profile===profile&&target.reverseId===item.id?target:null;
 }
 if(studio(id))return null;
 const target=readLegacy(profile,id)||(alias===id?commuteFallback(profile,id):null);
 if(!target||target.id!==id||target.profile!==profile)return null;
 // Preserve the established walk-only commute shortcut. All other conflicting
 // reciprocal links fail closed. Old saved pairs without a reverse link remain
 // usable in the explicitly declared direction.
 if(target.reverseId&&target.reverseId!==item.id&&!(profile==="monika"&&alias===id&&item.id==="home-citronella-260"))return null;
 return target;
}
