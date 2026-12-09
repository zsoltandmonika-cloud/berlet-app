'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const dir=path.join(__dirname,'../guardian'),read=n=>fs.readFileSync(path.join(dir,n),'utf8');
const api=require('../guardian/guardian-bkk-extra-route-v912.js');
const network=require('../guardian/bkk-network-v806.json');
test('v912 existing BKK directed GTFS stop patterns cover tram 41, HEV H5 and metro M2 without invented track geometry',()=>{
 const parsed=api.parse(network,new Date(network.generatedAt).getTime()+1000);
 assert.ok(parsed instanceof Map);for(const key of ['tram:41','hev:H5','metro:M2','trolley:75','bus:6','tram:6','tram:19'])assert.ok(parsed.has(key),key);
 assert.notEqual(parsed.get('bus:6'),parsed.get('tram:6'));
 assert.equal(parsed.has('bus:19'),network.routes.some(r=>r.id==='19'&&r.mode==='bus'));
 // The current official snapshot includes all distinct directed stop patterns,
 // not just the previously exported most frequent pattern.
 assert.match(network.limitations,/All distinct GTFS stop patterns/);
 for(const limit of ['no exact operating times','live transfers','guaranteed service'])
  assert.ok(network.limitations.includes(limit),limit);
 const variants=parsed.get('tram:19');
 assert.ok(variants.length>1&&variants.length<=6);
 for(const variant of variants){
  const original=network.routes.find(r=>r.id==='19'&&r.mode==='tram'&&
   r.direction===variant.direction&&r.headsign===variant.headsign&&
   r.stops.length===variant.stops.length&&r.stops.every((stop,i)=>
    stop[0]===variant.stops[i].id&&stop[2]===variant.stops[i].lat&&stop[3]===variant.stops[i].lng));
  assert.ok(original,'Every displayed coordinate sequence must originate from the official stop pattern');
 }
});
test('v912 Watchlist offers one Mutasd/Elrejt toggle for source-backed BKK favorites',()=>{
 const s=read('guardian-bkk-watchlist-v814.js');
 assert.match(s,/if\(route\)\{/);
 assert.match(s,/extra\.showLine\(key\)/);
 assert.match(s,/extra\.setLineVisible\(key,false\)/);
 assert.match(s,/const liveFilter=w\.HH_BKK_LIVE_PER_LINE_V909/);
 assert.match(s,/hh-bkk-watch-unified-v1/);
 assert.match(read('index.html'),/guardian-bkk-extra-route-v912\.js/);
});
test('v912 popup is opt-in, source-aware, and does not invent vehicle locations/ETA',()=>{
 const e=read('guardian-bkk-extra-route-v912.js'),m=read('bkk-live-map-v793.js');
 assert.match(e,/sematikus/);
 assert.match(e,/setDOMContent\(root\)/);
 assert.match(m,/setDOMContent\(el\)/);
 assert.match(m,/stopPropagation/);
 assert.match(read('guardian-transit-v791.js'),/routeDetailsPopup/);
 assert.match(m,/hhSetVehicle/);
 assert.doesNotMatch(e,/geolocation|setInterval\(|Math\.random\(/);
});
