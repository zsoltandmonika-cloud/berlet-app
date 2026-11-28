const {test}=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const vm=require("node:vm");
const root=path.join(__dirname,"../guardian");
const script=fs.readFileSync(path.join(root,"guardian-smart-match-micro-v1.js"),"utf8");
const css=fs.readFileSync(path.join(root,"guardian-smart-match-micro-v1.css"),"utf8");
const window={};
vm.runInNewContext(script,{window,document:{readyState:"loading",addEventListener(){}}});
const fn=window.HH_GUARDIAN_SMART_MATCH_MICRO_V1.destinationForRoute;
test("canonical destinations are profile-scoped, unknown routes are hidden",()=>{
 for(const [id,p,label,kind] of [
 ["monika-home-to-office","m","TO WORK","work"],
 ["monika-260","m","TO HOME","home"],
 ["family-home-to-david-anna","m","TO DÁVID","family"],
 ["family-david-anna-to-home","m","TO HOME","home"],
 ["zsolt-home-to-david-anna","z","TO DÁVID","family"],
 ["zsolt-david-anna-to-home","z","TO HOME","home"]]){
  assert.deepEqual(Array.from(fn(id,p)),[label,kind]);
 }
 assert.equal(fn("family-home-to-david-anna","z"),null);
 assert.equal(fn("custom-route","m"),null);
 assert.equal(fn(null,"m"),null);
});
test("footer label uses fixed-size text and no additional network or GPS calls",()=>{
 assert.match(script,/foot\.append\(note,transfer,destination\)/);
 assert.match(script,/destination\.hidden=!target/);
 assert.match(script,/params\.get\("pinned"\)==="1"/);
 assert.doesNotMatch(script,/\bfetch\(|geolocation|XMLHttpRequest/);
 for(const color of ["#69e6b2","#70c8ff","#ffd479"])assert.ok(css.includes(color));
});
