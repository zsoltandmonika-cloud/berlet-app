import test from "node:test";import assert from "node:assert/strict";
import {quickPairTarget} from "../guardian/smart-match-studio/studio-quick-pair-v1.mjs";
const pair=(profile,a,b)=>[{id:a,profile,reverseId:b},{id:b,profile,reverseId:a}];
const read=rows=>(p,id)=>rows.find(x=>x.profile===p&&x.id===id)||null;
test("Existing commute, family I/II and Morgan routes keep exact bidirectional pair",()=>{
 for(const [p,a,b] of [["monika","monika-home-to-office","monika-260"],["monika","family-home-to-david-anna","family-david-anna-to-home"],["monika","family-home-to-david-anna-ii","family-david-anna-to-home-ii"],["zsolt","zsolt-home-to-david-anna","zsolt-david-anna-to-home"],["zsolt","zsolt-home-to-morgan-stanley","zsolt-morgan-stanley-to-home"]]){
 const [x,y]=pair(p,a,b),opts={readLegacy:read([x,y])};assert.equal(quickPairTarget(x,p,opts),y);assert.equal(quickPairTarget(y,p,opts),x);}
});
test("Generic Studio pairs resolve for both profiles; standalone and unrelated routes do not",()=>{
 for(const p of ["monika","zsolt"]){const [x,y]=pair(p,"studio-out","studio-back"),opts={readStudio:read([x,y])};
 assert.equal(quickPairTarget(x,p,opts),y);assert.equal(quickPairTarget(y,p,opts),x);
 assert.equal(quickPairTarget({...x,reverseId:null},p,opts),null);
 assert.equal(quickPairTarget(x,p,{readStudio:read([{...y,reverseId:"studio-other"}])}),null);
 assert.equal(quickPairTarget(x,p,{readStudio:()=>({...y,profile:p==="monika"?"zsolt":"monika"})}),null);}
 const party={id:"studio-monika-party-office-restaurant",profile:"monika",reverseId:null};assert.equal(quickPairTarget(party,"monika"),null);
});
test("Existing commute fallback is preserved; missing custom reverse is never invented",()=>{
 const [x,y]=pair("monika","monika-home-to-office","monika-260");assert.equal(quickPairTarget(x,"monika",{commuteFallback:()=>y}),y);
 assert.equal(quickPairTarget({id:"home-citronella-260",profile:"monika"},"monika",{commuteFallback:()=>y}),y);
 assert.equal(quickPairTarget({id:"custom-a",profile:"monika",reverseId:"custom-b"},"monika"),null);
});
