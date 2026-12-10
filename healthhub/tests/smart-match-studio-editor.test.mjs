import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {networkIndex} from "../guardian/smart-match-studio/schema-core-v1.mjs";
import {stopSuggestions,legKey,makeEditorChoices,chooseLegs,prepareStudioPair,makeReverseChoices} from "../guardian/smart-match-studio/schema-editor-controller-v1.mjs";
const network=JSON.parse(readFileSync(new URL("../guardian/bkk-network-v806.json",import.meta.url),"utf8"));
const index=networkIndex(network,Date.parse(network.generatedAt));
const places=["Kocsis Sándor út","Bécsi út / Vörösvári út","Mester utca / Könyves Kálmán körút","Haller utca / Mester utca"];
test("Predictive stop search and all approved directional choices",()=>{
 assert.ok(stopSuggestions(index,"Kocsis Sandor").includes(places[0]));
 const groups=makeEditorChoices(index,{waypoints:places,preferences:["260","1","2B"].map(line=>({line,mode:line==="260"?"bus":"tram"}))});
 assert.ok(groups.every(g=>g.choices.length));
 const selected=groups.map(g=>legKey(g.choices[0])),legs=chooseLegs(groups,selected);
 assert.deepEqual(legs.map(l=>l.line),["260","1","2B"]);
 const meta={id:"studio-ui-out",reverseId:"studio-ui-back",title:"Dávidék II.",origin:"Otthon",destination:"Dávidék",owner:"monika",shared:true,legs};
 const [forward]=prepareStudioPair(index,meta);
 const back=makeReverseChoices(index,forward);
 assert.ok(back.every(g=>g.choices.length));
 const reverseLegs=chooseLegs(back,back.map(g=>legKey(g.choices[0])));
 const pair=prepareStudioPair(index,{...meta,reverseLegs});
 assert.deepEqual(pair[1].legs.map(l=>l.line),["2B","1","260"]);
 assert.equal(pair[0].reverseId,pair[1].id);
 assert.equal(pair[1].reverseId,pair[0].id);
 assert.equal(pair[1].origin,"Dávidék");
});
test("Editor refuses ambiguous and nonexistent legs",()=>{
 const groups=makeEditorChoices(index,{waypoints:[places[0],places[1]]});
 const one=groups[0].choices[0];assert.ok(one);
 assert.throws(()=>chooseLegs([{choices:[one,{...one,direction:"alternative"}]}],[""]),/selection_required/);
 assert.throws(()=>chooseLegs([{choices:[]}],[""]),/selection_required/);
});
test("Isolated UI explicitly saves to Studio, not production tracker",()=>{
 const root=new URL("../guardian/smart-match-studio/",import.meta.url),html=readFileSync(new URL("index.html",root),"utf8"),js=readFileSync(new URL("studio-v1.mjs",root),"utf8");
 for(const id of ["editor","waypoints","choices","reverseChoices","preview","save","library","share"])assert.ok(html.includes('id="'+id+'"'));
 assert.match(html,/Mentés a Studio sématárba/);
 assert.match(js,/await verifyAndSave/);
 assert.doesNotMatch(js,/sh9-smart-match-active-pin|hh-smart-match-family-stage|guardian-smart-match-pin/);
});
