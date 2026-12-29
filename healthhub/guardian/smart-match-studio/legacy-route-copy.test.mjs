import test from "node:test";
import assert from "node:assert/strict";
import {previewCopy,commitCopy} from "./legacy-route-copy-v1.mjs";
import {selectableLegacy} from "./studio-guardian-select-v1.mjs";
const M="sh9-smart-match-templates-v1-m",Z="sh9-smart-match-templates-v1-z",PIN="sh9-smart-match-active-pin-v1-z";
const storage=(data={})=>{const map=new Map(Object.entries({"hh-profile":"m",...data}));return {getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,String(v)),snapshot:()=>JSON.stringify([...map])}};
const read=s=>[selectableLegacy(s,"monika"),selectableLegacy(s,"zsolt")];
const plan=s=>previewCopy(s,...read(s));
test("real built-in commute pair copies atomically, known family aliases preserved",()=>{
 const s=storage({[PIN]:"zsolt-home-to-morgan-stanley","hh-smart-match-family-stage-v1:m":"private"});
 const p=plan(s);assert.deepEqual(p.additions.map(x=>x.id).sort(),["monika-260","monika-home-to-office"]);
 assert.equal(p.additions.find(x=>x.id==="monika-260").reverseId,"monika-home-to-office");
 assert.ok(p.additions.every(x=>x.profile==="zsolt"&&!x.pinned));
 assert.equal(commitCopy(s,...read(s),p),2);
 assert.equal(s.getItem(M),null);assert.equal(s.getItem(PIN),"zsolt-home-to-morgan-stanley");
 assert.equal(s.getItem("hh-smart-match-family-stage-v1:m"),"private");
 assert.equal(plan(s).additions.length,0);
});
test("existing custom target route cannot be overwritten",()=>{
 const s=storage();const candidate=plan(s).additions[0];
 s.setItem(Z,JSON.stringify([{...candidate,originWalkMin:29}]));
 const old=s.snapshot();const p=plan(s);assert.equal(p.additions.length,0);assert.ok(p.rows.some(x=>x.status==="review"&&x.reason.includes("eltérő")));
 assert.equal(commitCopy(s,...read(s),p),0);assert.equal(s.snapshot(),old);
});
test("source changes, target changes, profile changes and malformed storage fail closed",()=>{
 for(const change of [s=>s.setItem(M,"[]"),s=>s.setItem(Z,"[]"),s=>s.setItem("hh-profile","z"),s=>s.setItem(Z,"invalid")]){
  const s=storage(),p=plan(s);change(s);const old=s.snapshot();assert.throws(()=>commitCopy(s,...read(s),p));assert.equal(s.snapshot(),old);
 }
});
test("unsupported private favorite and draft routes are not copied",()=>{
 const s=storage(),sample=read(s)[0].find(x=>x.id==="monika-260");
 s.setItem(M,JSON.stringify([{...sample,id:"custom-favorite",reverseId:null,originFavoriteSlot:3},{...sample,id:"custom-draft",reverseId:null,multiLegDraft:true}]));
 const p=plan(s);assert.ok(p.rows.filter(x=>x.ids[0].startsWith("custom-")).every(x=>x.status==="review"));
});
test("only target write, no pin, date, journey or unknown live fields copied",()=>{
 const s=storage(),sample=read(s)[0].find(x=>x.id==="monika-260");
 s.setItem(M,JSON.stringify([{...sample,id:"custom-test",reverseId:null,pinned:true,arrivalTargetDate:"2026-12-29",vehicleId:"private",livePrediction:123}]));
 const old=s.getItem(M),p=plan(s),c=p.additions.find(x=>x.id==="custom-test");
 for(const k of ["pinned","arrivalTargetDate","vehicleId","livePrediction"])assert.equal(Object.hasOwn(c,k),false);
 commitCopy(s,...read(s),p);assert.equal(s.getItem(M),old);assert.equal(s.getItem(PIN),null);
});
test("broken reciprocal pair and failed write leave original data unchanged",()=>{
 const s=storage(),sample=read(s)[0].find(x=>x.id==="monika-260");
 s.setItem(M,JSON.stringify([{...sample,id:"custom-broken",reverseId:"missing"}]));
 const p=plan(s);assert.ok(p.rows.some(x=>x.ids.includes("custom-broken")&&x.status==="review"));const old=s.snapshot();
 const set=s.setItem;s.setItem=(k,v)=>{if(k===Z)throw Error("quota");set(k,v)};
 assert.throws(()=>commitCopy(s,...read(s),p));assert.equal(s.snapshot(),old);
});
