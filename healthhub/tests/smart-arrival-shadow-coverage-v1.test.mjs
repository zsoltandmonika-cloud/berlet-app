import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {arrivalCoverage} from '../../supabase/functions/hh-bkk-live-v793-preview/arrival-shadow-coverage-v1.mjs';
const now=1800000000000;
const v={vehicle:{id:'vehicle-fixture'},trip:{tripId:'trip-fixture',routeId:'2600',startDate:'20270115',directionId:1},timestamp:now/1000,currentStopSequence:12,currentStatus:0,stopId:'F00630',position:{latitude:47.57,longitude:19.01}};
const feed={header:{timestamp:now/1000},entity:[{vehicle:v}]};
const sample=vehicle=>arrivalCoverage({...feed,entity:[{vehicle}]},now);
test('BKK aggregate diagnostics require explicit fresh source fields',()=>{
 assert.equal(sample(v).complete,1);
 assert.equal(sample(v).bobitaCandidate,1);
 const inherited={...v};delete inherited.currentStatus;Object.setPrototypeOf(inherited,{currentStatus:0});
 assert.equal(sample(inherited).statusField,0);
 assert.equal(sample({...v,trip:{...v.trip,startDate:''}}).complete,0);
 assert.equal(sample({...v,trip:{...v.trip,directionId:0}}).bobitaCandidate,0);
 assert.equal(sample({...v,trip:{...v.trip,routeId:'other'}}).rows,0);
 assert.equal(sample({...v,timestamp:now/1000-31}).complete,0);
 assert.equal(arrivalCoverage({...feed,header:{timestamp:now/1000-91}},now).status,'feed-unavailable');
 assert.equal(arrivalCoverage({...feed,header:{timestamp:now/1000-31}},now).complete,0);
 assert.doesNotMatch(JSON.stringify(sample(v)),/vehicle-fixture|trip-fixture|47\.57|19\.01/);
});
test('shadow uses existing fetch path, bounded expiry, kill switch and isolated error handling',()=>{
 const src=readFileSync(new URL('../../supabase/functions/hh-bkk-live-v793-preview/index.ts',import.meta.url),'utf8');
 assert.ok(src.includes('Date.now()>=Date.parse("2026-12-04T20:40:00Z")&&Date.now()<Date.parse("2026-12-04T22:40:00Z")&&Deno.env.get("HH_ARRIVAL_SHADOW_V1")!=="0"'));
 assert.match(src,/try\{console\.info\("HH_ARRIVAL_SHADOW_V1",JSON\.stringify\(arrivalCoverage\(feed,Date\.now\(\)\)\)\)\}/);
});
