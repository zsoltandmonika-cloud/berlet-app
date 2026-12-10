import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createRequire} from "node:module";
import {networkIndex,resolveWaypoints,buildSchema} from "../guardian/smart-match-studio/schema-core-v1.mjs";
import {studioDay,loadStudioSources,verifyStudioSchema,readStudioLeg,studioDepartureRows} from "../guardian/smart-match-studio/schema-service-v1.mjs";
import {LIBRARY_KEY,readLibrary,visibleSchemas,saveSchemas,activateSchema,removeSchema} from "../guardian/smart-match-studio/schema-library-v1.mjs";
const require=createRequire(import.meta.url),base=require("../guardian/guardian-bkk-timetable-shards-v1172.js");
const root=new URL("../guardian/",import.meta.url),dir=new URL("bkk-timetable-v1172/",root);
const raw=JSON.parse(readFileSync(new URL("manifest.json",dir),"utf8"));
const network=JSON.parse(readFileSync(new URL("bkk-network-v806.json",root),"utf8"));
const now=Math.max(Date.parse(raw.generatedAt),Date.parse(network.generatedAt)),day=studioDay(now);
const index=networkIndex(network,now),manifest=base.validateManifest(raw,now);
const loadCalls=[];
const fetcher=async url=>{
 const u=new URL(url);u.search="";loadCalls.push(u.pathname);
 try{const b=readFileSync(u);return {ok:true,json:async()=>JSON.parse(b),text:async()=>b.toString("utf8")}}catch(_){return {ok:false}}
};
const api={...base,loadManifest:async opts=>base.validateManifest(raw,now),loadForPlans:(p,q,o)=>base.loadForPlans(p,q,{...o,baseUrl:dir.href})};
const places=["Kocsis Sándor út","Bécsi út / Vörösvári út","Mester utca / Könyves Kálmán körút","Haller utca / Mester utca"],lines=["260","1","2B"];
function schema(reverse=false,shared=true){
 const p=reverse?[...places].reverse():places,l=reverse?[...lines].reverse():lines;
 const legs=resolveWaypoints(index,p,l.map(line=>({line,mode:line==="260"?"bus":"tram"}))).map(x=>x.choices[0]);
 return buildSchema(index,{id:reverse?"studio-back":"studio-out",reverseId:reverse?"studio-out":"studio-back",title:reverse?"Hazafelé":"Dávidék",origin:reverse?"Dávidék":"Otthon",destination:reverse?"Otthon":"Dávidék",owner:"monika",shared,legs});
}
const memory=()=>{const map=new Map();return {getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k),map}};
test("Verify both directions using the actual checksum-verifying BKK loader; load one current leg only",async()=>{
 const sources=await loadStudioSources({api,fetcher,now});
 for(const s of [schema(),schema(true)]){
  const proof=await verifyStudioSchema(s,sources,{day,now});
  assert.equal(proof.available,true);
  assert.equal(proof.legs.length,3);
  assert.ok(proof.legs.every((p,i)=>p.fromStopId===s.legs[i].from.id&&p.toStopId===s.legs[i].to.id));
  const rows=await readStudioLeg(s.legs[0],sources,{day,now});
  assert.ok(rows.length>0);
  assert.ok(rows.every(r=>r.line===s.legs[0].line&&r.stopId===s.legs[0].from.id&&r.mode===s.legs[0].mode));
 }
 assert.ok(loadCalls.length>0);
 await assert.rejects(verifyStudioSchema(schema(),sources,{day:"1900-01-01",now}),/day_unavailable/);
 const broken={...sources,api:{...api,loadForPlans:async()=>({failedCount:1,requestedCount:1,days:[day],trips:[]})}};
 await assert.rejects(verifyStudioSchema(schema(),broken,{day,now}),/shards_unavailable/);
});
test("Save pair atomically, sharing explicit, independent activation; wrong stop proof rejected",async()=>{
 const sources=await loadStudioSources({api,fetcher,now}),a=schema(),b=schema(true),pa=await verifyStudioSchema(a,sources,{day,now}),pb=await verifyStudioSchema(b,sources,{day,now}),storage=memory();
 assert.deepEqual(readLibrary(storage).schemas,[]);
 assert.throws(()=>saveSchemas(storage,index,"monika",[{schema:a,proof:pa}],{now}),/pair_invalid/);
 assert.equal(storage.getItem(LIBRARY_KEY),null);
 assert.throws(()=>saveSchemas(storage,index,"monika",[{schema:a,proof:{...pa,legs:pa.legs.map(x=>({...x,fromStopId:"wrong"}))}},{schema:b,proof:pb}],{now}),/not_verified/);
 const doc=saveSchemas(storage,index,"monika",[{schema:a,proof:pa},{schema:b,proof:pb}],{activateId:a.id,now});
 assert.equal(doc.active.monika,a.id);assert.equal(doc.active.zsolt,null);
 assert.equal(visibleSchemas(doc,"zsolt").length,2);
 const shared=activateSchema(storage,"zsolt",b.id,pb,{now});
 assert.equal(shared.active.monika,a.id);assert.equal(shared.active.zsolt,b.id);
 assert.throws(()=>removeSchema(storage,"zsolt",a.id),/owner_required/);
 const remaining=removeSchema(storage,"monika",a.id);
 assert.equal(remaining.schemas.length,1);assert.equal(remaining.schemas[0].reverseId,null);
 assert.equal(remaining.active.monika,null);assert.equal(remaining.active.zsolt,b.id);
 assert.deepEqual([...storage.map.keys()],[LIBRARY_KEY]);
});
test("Private schema not exposed, storage corruption preserved, wrong route/direction never admitted",async()=>{
 const sources=await loadStudioSources({api,fetcher,now}),storage=memory(),a=schema(false,false),b=schema(true,false);
 const pa=await verifyStudioSchema(a,sources,{day,now}),pb=await verifyStudioSchema(b,sources,{day,now});
 saveSchemas(storage,index,"monika",[{schema:a,proof:pa},{schema:b,proof:pb}],{now});
 assert.equal(visibleSchemas(readLibrary(storage),"zsolt").length,0);
 assert.throws(()=>activateSchema(storage,"zsolt",a.id,pa,{now}),/activation_invalid/);
 assert.throws(()=>activateSchema(storage,"monika",a.id,pa,{now:now+37*3600000}),/not_verified/);
 storage.setItem(LIBRARY_KEY,"damaged");
 assert.throws(()=>readLibrary(storage),/corrupt/);assert.equal(storage.getItem(LIBRARY_KEY),"damaged");
 const l=a.legs[0],m=Math.floor(now/60000);
 const sample={routeId:l.routeId,line:l.line,mode:l.mode,stops:[[l.from.id,m,m,0,0],[l.to.id,m+2,m+2,0,0]]};
 assert.equal(studioDepartureRows([sample],l,day).length,1);
 assert.equal(studioDepartureRows([{...sample,stops:sample.stops.slice().reverse()}],l,day).length,0);
 assert.equal(studioDepartureRows([{...sample,routeId:"wrong"}],l,day).length,0);
});
