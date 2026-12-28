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

test('explicit street query rejects unrelated Photon streets and retains real ambiguous matches',()=>{
 const f=(street,city,lng)=>feature([lng,48],{name:street,street,city,housenumber:'4'});
 const raw={type:'FeatureCollection',features:[f('Vitéz utca','Miskolc',20),f('Likőr utca','Miskolc',21),f('Likőr utca','Budapest',22)]};
 assert.deepEqual(normalizeDestinations(raw,'Likőr utca').map(x=>x.lng),[21,22]);
 assert.deepEqual(normalizeDestinations(raw,'Miskolc, Likőr utca 4.').map(x=>x.lng),[21,22]);
 assert.deepEqual(normalizeDestinations(raw,'Nemlétező utca'),[]);
 assert.equal(normalizeDestinations(raw,'étterem').length,3);
});
