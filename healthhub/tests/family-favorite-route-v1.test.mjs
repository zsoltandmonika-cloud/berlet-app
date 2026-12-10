import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {DEFAULTS,valid,load,save,wall,day,stopPairs,departures,chooseJourney} from "../guardian/family-favorite-route-v1.mjs";
const source=readFileSync(new URL("../guardian/family-favorite-route-v1.mjs",import.meta.url),"utf8");
test("both directions are independent, editable and use the exact first vehicle",()=>{
 assert.ok(valid(DEFAULTS.out)&&valid(DEFAULTS.back));
 assert.deepEqual(DEFAULTS.out.legs.map(l=>l.line),["260","1","2B"]);
 assert.deepEqual(DEFAULTS.back.legs.map(l=>l.line),["2B","1","260"]);
 const mem=new Map(),storage={getItem:k=>mem.get(k)||null,setItem:(k,v)=>mem.set(k,v)};
 const edit=load(storage,"z","out");edit.walk=9;edit.legs[1].transfer=8;
 save(storage,"z","out",edit);assert.equal(load(storage,"z","out").walk,9);
 assert.equal(load(storage,"m","out").walk,5);assert.equal(load(storage,"z","back").walk,7);
 assert.throws(()=>save(storage,"z","out",{...edit,walk:-1}));
 assert.match(source,/firstOnly\?config\.legs\.slice\(0,1\):config\.legs/);
 assert.doesNotMatch(source,/serviceWorker|Notification\.requestPermission|supabase\.rpc/);
});
test("direction-specific stop pairs, no reverse or cancelled boarding, local time conversion",()=>{
 const date="2026-12-06",leg=DEFAULTS.out.legs[0];
 const network={routes:[{id:"260",mode:"bus",headsign:leg.headsign,stops:[["a",leg.from],["b",leg.to]]},{id:"260",mode:"bus",headsign:"Harsánylejtő",stops:[["c",leg.to],["a",leg.from]]}]};
 const pairs=stopPairs(network,leg);assert.deepEqual([...pairs],["a|b"]);
 const t=wall(date,"16:24");assert.equal(new Date(t).toISOString(),"2026-12-06T15:24:00.000Z");assert.equal(day(t),date);
 const m=t/60000,trip=(stops)=>({line:"260",mode:"bus",stops});
 const rows=departures([trip([["a",m,m,0,0],["b",m+9,m+9,0,0]]),trip([["b",m,m,0,0],["a",m+9,m+9,0,0]]),trip([["a",m+10,m+10,1,0],["b",m+19,m+19,0,0]])],leg,pairs,date,wall(date,"06:00"),wall(date,"22:00"));
 assert.equal(rows.length,1);assert.equal(rows[0].depart,t);
});
test("first-vehicle tracking does not require downstream service; full planning respects transfer buffer",()=>{
 const c=DEFAULTS.out,d="2026-12-06",ms=s=>wall(d,s);
 const row=(line,a,b)=>({line,depart:ms(a),arrive:ms(b)});
 const a=[row("260","16:24","16:33")],b=[row("1","16:34","17:08"),row("1","16:43","17:17")],cc=[row("2B","17:26","17:30")];
 const one=chooseJourney([a],c.legs,ms("16:00"),5,2,0);
 assert.equal(one.legs.length,1);assert.equal(one.leave,ms("16:17"));
 assert.equal(chooseJourney([a,b,[]],c.legs,ms("16:00"),5,2,7),null);
 const full=chooseJourney([a,b,cc],c.legs,ms("16:00"),5,2,7);
 assert.equal(full.legs[1].depart,ms("16:43"));assert.equal(full.arrival,ms("17:37"));
});
test("Legacy family shortcuts remain only in Smart Trip; Smart Match uses its existing schema selector",()=>{
 const match=readFileSync(new URL("../guardian/smart-260-connect/index.html",import.meta.url),"utf8");
 const trip=readFileSync(new URL("../../sh9/smart-travel/public-transport/smart-trip/index.html",import.meta.url),"utf8");
 assert.ok(!match.includes('id="shoFamilyFavoriteII"'));
 assert.ok(!match.includes("family-favorite-route-v1.mjs"));
 assert.ok(!match.includes("family-favorite-route-v1.css"));
 assert.ok(match.includes('id="pinTemplateSelect"'));
 assert.ok(match.includes('id="reverseBtn"'));
 assert.ok(trip.includes('id="shoFamilyFavoriteII" data-mode="planner"'));
 assert.ok(trip.includes("family-favorite-route-v1.mjs?v=1"));
});
