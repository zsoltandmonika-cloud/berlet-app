import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {runInNewContext} from "node:vm";
const loadFile=name=>readFileSync(new URL("../guardian/"+name,import.meta.url),"utf8");
const src=loadFile("guardian-comfort-preview-v1.js");
const micro=loadFile("guardian-smart-match-micro-v1.js");
const html=loadFile("index.html");
function load(q){
 const window={location:{href:"https://example.test/guardian/?"+q}};
 const document={currentScript:{src:"https://example.test/guardian/guardian-comfort-preview-v1.js"},createElement:()=>({}),head:{append:()=>{}}};
 runInNewContext(src,{window,document,URL});
 return window.HH_GUARDIAN_COMFORT_PREVIEW_V1;
}
const preview=load("boardingPreview=1&comfortPreview=1");
const identity={tripId:"T",vehicleId:"V",serviceDate:"20261209"};
const evidence={...identity,mode:"tram",lowFloor:true};
test("normal and existing boarding-only modes are unchanged",()=>{
 for(const q of ["","boardingPreview=1","comfortPreview=1"])assert.equal(load(q),undefined);
 assert.ok(preview);
});
test("tram route number alone is never evidence",()=>{
 for(const line of ["17","19","41"])assert.equal(preview.vehicleAsset("tram",{...identity,line},null).label,"Villamos");
});
test("same trip, vehicle and service day evidence selects representative new/classic tram",()=>{
 assert.equal(preview.vehicleAsset("tram",identity,evidence).asset,"tram-modern.png");
 assert.equal(preview.vehicleAsset("tram",identity,{...evidence,lowFloor:false}).asset,"tram-classic.png");
});
test("mismatched and incomplete vehicle evidence remains neutral",()=>{
 for(const e of [{...evidence,tripId:"OTHER"},{...evidence,vehicleId:"OTHER"},{...evidence,serviceDate:"20261208"},{...evidence,lowFloor:undefined},{...evidence,mode:"bus"}])assert.equal(preview.vehicleAsset("tram",identity,e).asset,null);
 assert.equal(preview.vehicleAsset("bus",identity,null).label,"Busz");
});
test("visual layer preserves native boarding handler and is loaded before micro",()=>{
 assert.ok(html.indexOf("guardian-comfort-preview-v1.js")>=0&&html.indexOf("guardian-comfort-preview-v1.js")<html.indexOf("guardian-smart-match-micro-v1.js?"));
 assert.ok(micro.includes("try{updateNative()}finally{renderComfort()}"));
 assert.ok(micro.includes('boarding.addEventListener("click"'));
 assert.ok(src.includes("boarding.append(label)"));
});
