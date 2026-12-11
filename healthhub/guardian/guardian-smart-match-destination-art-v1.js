/* Exact profile-bound departure-origin artwork for commute routes. No GPS, title guessing or data writes. */
(function(root){
'use strict';
function selectDestinationArt(profile,routeId){
 if(profile==="m"&&routeId==="studio-monika-party-office-restaurant")return {kind:"office",asset:"office-becsi-corner-v3.webp",label:"Bécsi Corner Irodaház",palette:"rosegold"};
 if(profile==="m"&&routeId==="studio-monika-party-restaurant-home")return {kind:"restaurant",asset:"strike-bowling-v1.webp",label:"Strike Bowling Club & Étterem",palette:"rosegold"};
 if((profile==="m"&&["family-home-to-david-anna-ii","family-david-anna-to-home-ii"].includes(routeId))||(profile==="z"&&["zsolt-home-to-david-anna-ii","zsolt-david-anna-to-home-ii"].includes(routeId)))return selectDestinationArt(profile,routeId.slice(0,-3));
 const familyOut=(profile==="m"&&routeId==="family-home-to-david-anna")||(profile==="z"&&routeId==="zsolt-home-to-david-anna");
 const familyBack=(profile==="m"&&routeId==="family-david-anna-to-home")||(profile==="z"&&routeId==="zsolt-david-anna-to-home");
 if(familyOut||familyBack)return {kind:"home",asset:familyOut?"home-lakokert-v2.webp":"home-rosegold.webp",label:familyOut?"Home":"Dávid & Anna · illusztráció",familyOrigin:familyBack,palette:profile==="z"?"silver":"rosegold"};
 const byProfile={m:{"monika-260":"office","monika-home-to-office":"home","home-citronella-260":"home","family-david-anna-to-home":"home"},z:{"zsolt-home-to-morgan-stanley":"home","zsolt-morgan-stanley-to-home":"office","zsolt-david-anna-to-home":"home"}};
 if(!Object.prototype.hasOwnProperty.call(byProfile,profile)||!Object.prototype.hasOwnProperty.call(byProfile[profile],routeId))return null;
 const kind=byProfile[profile][routeId];
 const commute=["monika-260","monika-home-to-office","home-citronella-260","zsolt-home-to-morgan-stanley","zsolt-morgan-stanley-to-home"].includes(routeId);
 const asset=commute&&kind==="home"?"home-lakokert-v2.webp":profile==="m"&&routeId==="monika-260"?"office-becsi-corner-v3.webp":kind+"-rosegold.webp";
 return {kind,asset,label:profile==="m"&&routeId==="monika-260"?"Bécsi Corner Irodaház":kind==="home"?"Home":"Iroda",palette:profile==="z"?"silver":"rosegold"};
}
async function readFamilyOriginArt(api){
 if(!api?.auth)return null;
 const {data:s,error:se}=await api.auth.getSession();if(se||!s?.session?.access_token)return null;
 // RLS grants this read only to the authenticated family with access to both profiles.
 const {data,error}=await api.from("hh_studio_hero_pack_v1").select("family_origin:payload->upgrade01->>family-origin").eq("pack_id","golden-v1").maybeSingle();
 if(error)return null;
 const src=data?.family_origin;
 if(typeof src!=="string"||src.length>600000||!/^data:image\/webp;base64,[A-Za-z0-9+/]+={0,2}$/.test(src))return null;
 try{const b=atob(src.slice(23,39));return b.slice(0,4)==="RIFF"&&b.slice(8,12)==="WEBP"?src:null}catch(_){return null}
}
const api=Object.freeze({selectDestinationArt,readFamilyOriginArt});
if(typeof module==='object'&&module.exports)module.exports=api;else root.HH_SMART_MATCH_DESTINATION_ART_V1=api;
})(typeof window==='undefined'?globalThis:window);
