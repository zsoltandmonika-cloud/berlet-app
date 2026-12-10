import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {networkIndex,resolveWaypoints,buildSchema} from "../guardian/smart-match-studio/schema-core-v1.mjs";
import {LIBRARY_KEY} from "../guardian/smart-match-studio/schema-library-v1.mjs";
import {studioTemplate,studioTemplates,readStudioTemplate,studioRoute,studioProgress,studioCurrentLeg,advanceStudio,studioCompleted,STUDIO_SESSION_KEY} from "../guardian/smart-match-studio/schema-tracker-bridge-v1.mjs";
const network=JSON.parse(readFileSync(new URL("../guardian/bkk-network-v806.json",import.meta.url),"utf8"));
const now=Date.parse(network.generatedAt),index=networkIndex(network,now);
const places=["Kocsis Sándor út","Bécsi út / Vörösvári út","Mester utca / Könyves Kálmán körút","Haller utca / Mester utca"];
const lines=["260","1","2B"],legs=resolveWaypoints(index,places,lines.map(line=>({line,mode:line==="260"?"bus":"tram"}))).map(g=>g.choices[0]);
const make=(extra={})=>buildSchema(index,{id:"studio-reference",title:"Dávidék II.",origin:"Otthon",destination:"Dávidék",owner:"monika",shared:true,legs,...extra});
test("Studio route projection uses official stop identity and preserves the existing runtime shape",()=>{
 const schema=make(),item=studioTemplate(schema,"zsolt"),route=studioRoute(item);
 assert.equal(item.profile,"zsolt");
 assert.equal(item.id,schema.id);
 assert.deepEqual(route.legs.map(l=>l.line),lines);
 for(let i=0;i<legs.length;i++){
  assert.equal(route.legs[i].exactLeg.from.id,legs[i].from.id);
  assert.equal(route.legs[i].exactLeg.to.id,legs[i].to.id);
  assert.equal(route.legs[i].feed,"studio");
 }
 assert.equal(studioTemplate(make({shared:false}),"zsolt"),null);
 assert.equal(studioRoute({...item,id:"monika-260"}),null);
 assert.equal(studioRoute({id:"family-home-to-david-anna",profile:"monika"}),null);
});
test("Generic tracker follows a variable number of stages, with explicit boarding and alighting",()=>{
 const item=studioTemplate(make({legs:[...legs,...legs]}),"monika");
 let p=studioProgress(item,null,now);
 assert.equal(p.stage,0);
 assert.equal(advanceStudio(item,p,{mode:"tram",line:"1",ms:now},now),null);
 for(const leg of item.studioSchema.legs){
  const current=studioCurrentLeg(item,p);
  assert.equal(current.line,leg.line);
  const old=p.stage;
  p=advanceStudio(item,p,{mode:leg.mode,line:leg.line,ms:now},now);
  assert.equal(p.stage,old+1);
  assert.equal(p.boarded.line,leg.line);
  assert.equal(studioCompleted(item,p),false);
  p=advanceStudio(item,p,null,now);
  assert.equal(p.stage,old+1);
  assert.equal(p.boarded,null);
 }
 assert.equal(studioCompleted(item,p),true);
 assert.equal(studioCurrentLeg(item,p),null);
 assert.equal(advanceStudio(item,p,{mode:"bus",line:"260",ms:now},now),null);
 assert.equal(studioProgress(item,null,now).stage,0);
});
test("Schema revision, route changes and stale sessions fail closed; legacy keys not touched",()=>{
 const item=studioTemplate(make(),"monika"),p=advanceStudio(item,null,{mode:"bus",line:"260",ms:now},now);
 assert.equal(studioProgress(item,p,now).stage,1);
 const changed=studioTemplate(make({legs:[...legs,legs[0]]}),"monika");
 assert.equal(studioProgress(changed,p,now).stage,0);
 assert.equal(studioProgress(item,p,now+14400000).stage,0);
 assert.equal(studioProgress(studioTemplate(make({id:"studio-other"}),"monika"),p,now).stage,0);
 assert.equal(studioCompleted(changed,p),false);
 assert.notEqual(STUDIO_SESSION_KEY,"hh-smart-match-family-stage-v1:");
 const data={version:1,revision:0,schemas:[make(),make({id:"studio-private",shared:false})],active:{monika:null,zsolt:null}};
 const keys=[],storage={getItem:k=>{keys.push(k);return JSON.stringify(data)},setItem:()=>{throw Error("read only")}};
 assert.equal(studioTemplates(storage,"monika").length,2);
 assert.equal(studioTemplates(storage,"zsolt").length,1);
 assert.equal(readStudioTemplate(storage,"zsolt","studio-private"),null);
 assert.equal(readStudioTemplate(storage,"monika","monika-260"),null);
 assert.ok(keys.every(k=>k===LIBRARY_KEY));
});
