import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {networkIndex} from "../guardian/smart-match-studio/schema-core-v1.mjs";
import {PARTY_PRESETS,partySchema,heroFor} from "../guardian/smart-match-studio/studio-premium-v2.mjs";
const raw=JSON.parse(fs.readFileSync(new URL("../guardian/bkk-network-v806.json",import.meta.url)));
const index=networkIndex(raw,Date.parse(raw.generatedAt)+60000);
test("Party routes use exact official topology, are independent and Mónika-only",()=>{
 const schemas=PARTY_PRESETS.map(p=>partySchema(index,p,"monika"));
 assert.deepEqual(schemas.map(s=>s.legs.map(l=>l.line)),[["19","133E"],["1","260"]]);
 assert.ok(schemas.every(s=>!s.shared&&s.reverseId===null&&s.owner==="monika"));
 assert.throws(()=>partySchema(index,PARTY_PRESETS[0],"zsolt"));
 assert.deepEqual(schemas.map(s=>s.legs.map(l=>[l.from.id,l.to.id])),[[["F00136","008590"],["F02142","F02236"]],[["066458","F00569"],["008412","056124"]]]);
});
test("Artwork selection is distinct, read-only and preserves existing identifiers",()=>{
 const ids=["monika-home-to-office","monika-260","family-home-to-david-anna","family-david-anna-to-home",...PARTY_PRESETS.map(p=>p.id)];
 assert.equal(new Set(ids.map(id=>heroFor(id).key)).size,6);
 assert.equal(heroFor("family-home-to-david-anna-ii").key,"home-family");
 assert.equal(heroFor("unrecognized","Custom").title,"Custom");
});

test("Strike display metadata names the official venue without changing the verified legs",()=>{const [out,back]=PARTY_PRESETS;assert.equal(out.destination,back.origin);assert.match(out.destination,/Strike Bowling Club & Étterem · Budafoki út 111–113/);assert.equal(heroFor(out.id).title,"Iroda → Strike Bowling");assert.equal(heroFor(back.id).title,"Strike Bowling → Otthon");assert.match(heroFor(back.id).from,/strike-bowling-v1\.webp$/)});
