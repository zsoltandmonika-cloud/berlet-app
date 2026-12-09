/* Exact profile-bound destination artwork. No GPS, title guessing or data writes. */
(function(root){
'use strict';
function selectDestinationArt(profile,routeId){
 const byProfile={m:{"monika-260":"home","monika-home-to-office":"office","home-citronella-260":"office","family-david-anna-to-home":"home"},z:{"zsolt-home-to-morgan-stanley":"office","zsolt-morgan-stanley-to-home":"home","zsolt-david-anna-to-home":"home"}};
 if(!Object.prototype.hasOwnProperty.call(byProfile,profile)||!Object.prototype.hasOwnProperty.call(byProfile[profile],routeId))return null;
 const kind=byProfile[profile][routeId];
 return {kind,asset:kind+"-rosegold.webp",label:kind==="home"?"Home":"Iroda",palette:profile==="z"?"silver":"rosegold"};
}
const api=Object.freeze({selectDestinationArt});
if(typeof module==='object'&&module.exports)module.exports=api;else root.HH_SMART_MATCH_DESTINATION_ART_V1=api;
})(typeof window==='undefined'?globalThis:window);
