/* Studio UI route artwork and optional, explicit Christmas presets.
   Legacy IDs and browser storage are never written here. */
import {legChoices,buildSchema} from "./schema-core-v1.mjs";
const art="../assets/smart-match-destinations/";
export const PARTY_DAY="2026-12-11";
export const PARTY_PRESETS=Object.freeze([
 {id:"studio-monika-party-office-restaurant",title:"Iroda → Strike Bowling · Karácsonyi party",origin:"Bécsi Corner",destination:"Strike Bowling Club & Étterem · Budafoki út 111–113",segments:[{line:"19",mode:"tram",routeId:"3190",direction:"0",from:"F00136",to:"008590"},{line:"133E",mode:"bus",routeId:"1335",direction:"0",from:"F02142",to:"F02236"}]},
 {id:"studio-monika-party-restaurant-home",title:"Strike Bowling → Otthon · Karácsonyi party",origin:"Strike Bowling Club & Étterem · Budafoki út 111–113",destination:"Otthon",segments:[{line:"1",mode:"tram",routeId:"3010",direction:"0",from:"066458",to:"F00569"},{line:"260",mode:"bus",routeId:"2600",direction:"1",from:"008412",to:"056124"}]}
]);
export function partySchema(index,preset,profile){
 if(profile!=="monika"||!PARTY_PRESETS.includes(preset))throw Error("studio_party_profile");
 const legs=preset.segments.map(s=>{const c=legChoices(index,{id:s.from},{id:s.to},{line:s.line,mode:s.mode,routeId:s.routeId,direction:s.direction});if(c.length!==1)throw Error("studio_party_stop_unverified");return c[0]});
 return buildSchema(index,{id:preset.id,title:preset.title,origin:preset.origin,destination:preset.destination,owner:profile,shared:false,reverseId:null,legs});
}
const home=art+"home-lakokert-v2.webp",office=art+"office-becsi-corner-v3.webp",family=art+"home-rosegold.webp",morgan=art+"office-rosegold.webp",strike=art+"strike-bowling-v1.webp";
const heroes={
 "home-office":{from:home,to:office,symbol:"⇢",title:"Otthon → Iroda",detail:"Testvérhegy · Bécsi Corner"},
 "office-home":{from:office,to:home,symbol:"⇢",title:"Iroda → Otthon",detail:"Bécsi Corner · Testvérhegy"},
 "home-family":{from:home,to:family,symbol:"⇢",title:"Otthon → Dávidék",detail:"Családi látogatás"},
 "family-home":{from:family,to:home,symbol:"⇢",title:"Dávidék → Otthon",detail:"Hazatérés"},
 "office-party":{from:office,to:strike,symbol:"🎄",title:"Iroda → Strike Bowling",detail:"Karácsonyi party · Budafoki út 111–113"},
 "party-home":{from:strike,to:home,symbol:"🎄",title:"Strike Bowling → Otthon",detail:"Ünnepi hazatérés"},
 "home-morgan":{from:home,to:morgan,symbol:"⇢",title:"Otthon → Morgan Stanley",detail:"Irodai útvonal"},
 "morgan-home":{from:morgan,to:home,symbol:"⇢",title:"Morgan Stanley → Otthon",detail:"Hazatérés"},
 generic:{from:null,to:null,symbol:"⇄",title:"Útvonaltervezés",detail:"Budapest · BKK"}
};
const map={
 "monika-home-to-office":"home-office","monika-260":"office-home","home-citronella-260":"home-office",
 "family-home-to-david-anna":"home-family","family-david-anna-to-home":"family-home",
 "zsolt-home-to-david-anna":"home-family","zsolt-david-anna-to-home":"family-home",
 "zsolt-home-to-morgan-stanley":"home-morgan","zsolt-morgan-stanley-to-home":"morgan-home",
 "studio-monika-party-office-restaurant":"office-party","studio-monika-party-restaurant-home":"party-home"
};
export function heroFor(id,title=""){
 const key=map[String(id||"").replace(/-ii$/,"")]||"generic";
 return {key,...heroes[key],...(key==="generic"&&title?{title:String(title).slice(0,85)}:{})};
}
