import {test} from 'node:test';
import assert from 'node:assert/strict';
import {destinationQuery,normalizeDestinations} from './calendar-event-map.mjs';
test('address validation and whitespace normalization',()=>{
 assert.equal(destinationQuery('  Budapest   Fő utca  '),'Budapest Fő utca');
 for(const bad of [null,12,'','AB','A'.repeat(201),'abc\u0000def'])assert.equal(destinationQuery(bad),null);
});
const feature=(coordinates,properties={name:'Example'})=>({geometry:{type:'Point',coordinates},properties});
test('geocoding rejects invalid coordinates and duplicate positions',()=>{
 const rows=normalizeDestinations({type:'FeatureCollection',features:[
  feature([19,47]),feature([19,47]),feature([181,47]),feature([19,91]),feature(['19',47]),feature([20,48],{}),
  feature([21,48],{street:'Example Street',housenumber:'1',city:'Example City'})
 ]});
 assert.equal(rows.length,2);
 assert.deepEqual(rows[0],{name:'Example',lng:19,lat:47});
 assert.match(rows[1].name,/Example Street 1/);
});
test('invalid or untrusted shapes fail closed; results are capped',()=>{
 assert.deepEqual(normalizeDestinations(null),[]);
 assert.deepEqual(normalizeDestinations({features:[]}),[]);
 assert.equal(normalizeDestinations({type:'FeatureCollection',features:Array.from({length:10},(_,i)=>feature([i,47]))}).length,6);
});
