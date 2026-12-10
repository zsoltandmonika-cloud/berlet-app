/* Verify the PUBLIC GitHub Pages deployment, not the local checkout.
 * No authentication, GPS, Dropbox, Supabase or health endpoints.
 */
"use strict";
const origin="https://zsoltandmonika-cloud.github.io/berlet-app";
const checks=[
 ["/healthhub/guardian/index.html","&manualLeg=9"],
 ["/healthhub/guardian/guardian-smart-match-pin-v1.mjs","manual-tram-follow"],
 ["/healthhub/guardian/index.html","&artSize=7"],
 ["/healthhub/guardian/index.html","&vehicleAlign=6"],
 ["/healthhub/guardian/index.html","&ragCenter=1"],
 ["/healthhub/guardian/index.html","&originArt=5"],
 ["/healthhub/guardian/guardian-smart-match-destination-art-v1.js","home-lakokert-v2.webp"],
 ["/healthhub/guardian/guardian-smart-match-destination-art-v1.js","office-korner-v2.webp"],
 ["/healthhub/guardian/index.html","&artFrame=4"],
 ["/healthhub/guardian/index.html","Frame v4: reclaim internal space"],
 ["/healthhub/guardian/smart-260-connect/","SHO Smart Trip AI"],
 ["/healthhub/guardian/smart-260-connect/index.html","Smart Match Timeline"],
 ["/healthhub/guardian/index.html","guardian-smart-match-pin-v1.mjs"],
 ["/healthhub/guardian/guardian-smart-match-pin-v1.mjs","MONIKA_DEFAULT"],
 ["/healthhub/guardian/index.html","guardian-smart-match-pin-v1.mjs?v=20261207-ql-race-guard"],
 ["/healthhub/guardian/guardian-smart-match-pin-v1.mjs","const dir=bus260DirectionForTemplate(item);"],
 ["/healthhub/guardian/guardian-smart-match-pin-v1.mjs","const full=full260Timetable(data,date,dir);"],
 ["/healthhub/guardian/guardian-smart-match-pin-v1.mjs","CITRONELLA_DEFAULT_APPLIED"],
 ["/healthhub/guardian/guardian-smart-match-pin-v1.mjs","focus the NEXT official 260 departure"],
 ["/healthhub/guardian/guardian-smart-match-pin-v1.css","hhSmartMatchPinV1"],
 ["/healthhub/guardian/index.html","guardian-smart-match-pin-v1.css?v=3"],
 ["/healthhub/guardian/index.html","guardian-bkk-watchlist-v814.js?v=962-unified-live-route"],
 ["/healthhub/guardian/index.html","guardian-bkk-watch-compact-v1.css?v=2"],
 ["/healthhub/guardian/index.html","guardian-bkk-brand-sheet-v1.css?v=1"],
 ["/healthhub/guardian/index.html","guardian-device-pack-live-v1056.css?v=1066-soft-glass-15"],
 ["/healthhub/guardian/index.html","quiet-luxury-family-reference-v2.css?v=42-quick-reverse"],
 ["/healthhub/guardian/index.html","&boardingLock=1"],
 ["/healthhub/guardian/guardian-smart-match-pin-v1.mjs","function activeBoardingLock()"],
 ["/healthhub/guardian/guardian-smart-match-micro-v1.js","function showEngagedPreview(x)"],
 ["/healthhub/guardian/smart-match-boarding-lock-v1.mjs","export function readConfirmedLeg("],
 ["/healthhub/guardian/guardian-bkk-hero-v2.css","bkk-live-dashboard-hero-v2.webp"],
 ["/healthhub/guardian/guardian-bkk-hero-v2.css","grid-template-columns:var(--bkk-hero-brand-w)"],
 ["/healthhub/guardian/guardian-bkk-hero-v2.css","#hhSmartLocationSwitchV1"],
 ["/healthhub/guardian/guardian-bkk-hero-v2.css",".hh-bkk-watch-header-v814"],
 ["/healthhub/guardian/index.html","<strong>BKK Watchlist</strong>"],
 ["/healthhub/guardian/guardian-bkk-brand-sheet-v1.css","--hh-bkk-brand:url("],
 ["/healthhub/guardian/guardian-bkk-brand-sheet-v1.css",'content:"LIVE"'],
 ["/healthhub/guardian/guardian-bkk-brand-sheet-v1.css","#hhBkkWatchToggleV858::before"],
 ["/healthhub/guardian/guardian-bkk-brand-sheet-v1.css",'[data-guardian-profile="m"]'],
 ["/healthhub/guardian/guardian-bkk-watch-compact-v1.css",'[data-live-enabled="true"]'],
 ["/healthhub/guardian/guardian-bkk-watch-compact-v1.css",'[data-live-enabled="false"]'],
 ["/healthhub/guardian/guardian-bkk-watch-compact-v1.css",'[data-visible="true"]'],
 ["/healthhub/guardian/guardian-bkk-watch-compact-v1.css",'[data-visible="false"]'],
 ["/healthhub/guardian/index.html","role=\"heading\" aria-level=\"3\""],
 ["/healthhub/guardian/guardian-bkk-watchlist-v814.js","content.hidden=false;"],
 ["/healthhub/guardian/guardian-bkk-watch-compact-v1.css","grid-template-areas:\"badge actions\" \"copy copy\""],
 ["/healthhub/guardian/guardian-smart-match-pin-v1.css",'content:"BKK élő"'],
 ["/healthhub/guardian/guardian-smart-match-pin-v1.css",'content:"ON"'],
 ["/healthhub/guardian/guardian-smart-match-pin-v1.css",'content:"OFF"'],
 ["/healthhub/guardian/smart-260-connect/app.mjs","sh9-smart-match-templates-v1-m"],
 ["/healthhub/guardian/smart-260-connect/app.mjs","sh9-smart-match-templates-v1-z"],
 ["/healthhub/guardian/smart-260-connect/index.html","app.mjs?v=20261128-family-safe&manualDirection=1"],
 ["/healthhub/guardian/guardian-smart-match-pin-v1.mjs","sh9-smart-match-active-pin-v1-z"],
 ["/healthhub/guardian/smart-260-connect/core.mjs","sh9.smart-match.template/1"],
 ["/healthhub/guardian/smart-260-connect/style.css","SH9 Smart Match"],
 ["/healthhub/guardian/smart-260-connect/index.html","full-260-v34.css?v=34"],
 ["/healthhub/guardian/smart-260-connect/app.mjs","function updateFull260Timeline("],
 ["/healthhub/guardian/smart-260-connect/core.mjs","function full260Timetable("],
 ["/healthhub/guardian/smart-260-connect/full-260-v34.css","Every official bus is visible"],
 ["/healthhub/guardian/guardian-smart-match-pin-v1.mjs","const target=profile===\"monika\"&&item?.id===\"home-citronella-260\""],
 ["/healthhub/guardian/smart-260-connect/visual-fidelity-v2.css","SHO Smart Match Visual Fidelity V2"],
 ["/healthhub/guardian/smart-260-connect/index.html","id=\"reverseBtn\""],
 ["/healthhub/guardian/smart-260-connect/app.mjs","function reverseCommute()"],
 ["/healthhub/guardian/smart-260-connect/index.html","familyTramAlias=1"],
 ["/healthhub/guardian/smart-260-connect/fleet-catalog-v940.mjs","FAMILY_TRAM_ALIASES"],
 ["/healthhub/guardian/smart-260-connect/core.mjs","monika-home-to-office"],
 ["/healthhub/guardian/smart-260-connect/clean-fullscreen-v3.css","Smart Match V3"],
 ["/healthhub/guardian/smart-260-connect/assets/smart-match-budapest-neon-hero-v2.svg","<svg"],
 ["/sh9/smart-travel/public-transport/smart-trip/","Smart Match megnyitása"],
 ["/sh9/smart-travel/lena-native/bkk/data/bkk-feed-manifest-v1106.json","feedEnd"]
];
const pause=ms=>new Promise(ok=>setTimeout(ok,ms));
async function checkOnce(path,expected){
 const u=origin+path+"?qa="+Date.now();
 const response=await fetch(u,{redirect:"error",signal:AbortSignal.timeout(12000)});
 const body=await response.text();
 if(response.status!==200||!body.includes(expected))
  throw Error(path+": status "+response.status+", expected marker "+JSON.stringify(expected)+", bytes "+body.length);
 return {path,status:response.status,bytes:body.length};
}
async function checkImage(){
 const path="/healthhub/guardian/assets/bkk-live-dashboard-hero-v2.webp";
 const response=await fetch(origin+path+"?qa="+Date.now(),{redirect:"error",signal:AbortSignal.timeout(12000)});
 const bytes=new Uint8Array(await response.arrayBuffer());
 const ascii=(i,n)=>String.fromCharCode(...bytes.slice(i,i+n));
 if(response.status!==200||bytes.length<4000||ascii(0,4)!=="RIFF"||ascii(8,4)!=="WEBP")
  throw Error(path+": public logo not valid WebP; status "+response.status+", bytes "+bytes.length);
 return {path,status:response.status,bytes:bytes.length,format:"WEBP"};
}

async function run(){
 for(let attempt=1;attempt<=8;attempt++){
  try{
   const result=[];
   for(const [path,expected] of checks)result.push(await checkOnce(path,expected));
   result.push(await checkImage());
   console.log("SMART-MATCH-LIVE-PAGES-VERIFIED",JSON.stringify(result));return;
  }catch(error){
   console.error("PAGES-TRY",attempt,error.message);
   if(attempt===8)throw error;
   await pause(9000);
  }
 }
}
run().catch(e=>{console.error("SMART-MATCH-LIVE-PAGES-FAILED",e.message);process.exitCode=1});
