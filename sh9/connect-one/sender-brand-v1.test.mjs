import test from 'node:test';
import assert from 'node:assert/strict';
import {senderBrand,senderBrandForDomain} from './sender-brand-v1.mjs';
test('exact supported domains and embedded image only',()=>{
 for(const [address,key] of [['news@aldi.hu','aldi'],['contact@KAPCSOLAT.ALDI.HU','aldi'],['news@allegro.hu','allegro'],['info@ertesitesek.allegro.hu','allegro'],['news@allegro.pl','allegro'],['news@allegro.cz','allegro'],['news@allegro.sk','allegro']]){
  const item=senderBrand(address);
  assert.equal(item?.key,key);
  assert.match(item.src,/^data:image\/webp;base64,UklGR/);
 }
});
test('single Gmail header is parsed without trusting its display name',()=>{
 assert.equal(senderBrand('"ALDI" <news@aldi.hu>',{rawHeader:true})?.key,'aldi');
 assert.equal(senderBrand('Allegro <news@allegro.hu>',{rawHeader:true})?.key,'allegro');
 assert.equal(senderBrand('ALDI <news@unknown.example>',{rawHeader:true}),null);
 assert.equal(senderBrand('ALDI'),null);
 assert.equal(senderBrand('ALDI <news@aldi.hu>'),null);
});
test('unsupported, malformed, deceptive and ambiguous inputs fail closed',()=>{
 for(const raw of ['news@aldi.hu.evil.example','news@notaldi.hu','news@allegro.hu@evil.example','info@ertesitesek.allegro.hu.evil.example','info@fake-ertesitesek.allegro.hu','news@allegro.hu; other@example.com','news@aldi.hu\nBcc: other@example.com','ALDI <news@aldi.hu>, Bad <bad@example.com>','ALDI <news@aldi.hu> extra','news@aldi.hu.','https://aldi.hu','..news@aldi.hu','news..x@aldi.hu','news@аldi.hu',null,{}]){
  assert.equal(senderBrand(raw,{rawHeader:true}),null);
 }
});

test('structured Outlook domain uses exact allowlist only',()=>{
 assert.equal(senderBrandForDomain('ERTESITESEK.ALLEGRO.HU')?.key,'allegro');
 for(const d of ['allegro','Allegro <news@allegro.hu>','ertesitesek.allegro.hu.evil.example','fake-ertesitesek.allegro.hu','allegro.hu.','news@allegro.hu',null,{}])assert.equal(senderBrandForDomain(d),null);
});

test('expanded local brand pack uses exact observed domains and inert SVG data',()=>{
 for(const [domain,key] of [["spotify.com","spotify"],["revolut.com","revolut"],["hirek.rossmann.hu","rossmann"],["akciok.penny.hu","penny"],["news.uaretail.hu","underarmour"]]){
  const brand=senderBrandForDomain(domain.toUpperCase());assert.equal(brand?.key,key);
  assert.equal(senderBrand('news@'+domain)?.key,key);
  assert.ok(brand.src.startsWith('data:image/svg+xml,'));
  const xml=decodeURIComponent(brand.src.split(',')[1]);
  assert.match(xml,/^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" width="24" height="24" viewBox="0 0 24 24"><path fill="#[0-9A-F]{6}" d="[MmLlHhVvCcSsQqTtAaZz0-9eE+.,\s-]+"\/><\/svg>$/);
  assert.equal(senderBrandForDomain(domain+'.evil.example'),null);
  assert.equal(senderBrandForDomain('fake-'+domain),null);
 }
});

 test('manual local candidates use exact published domains and inert assets',()=>{
 for(const [d,key] of [['hm.com','handm'],['duolingo.com','duolingo'],['shein.com','shein']]){
  const brand=senderBrandForDomain(d.toUpperCase());assert.equal(brand?.key,key);assert.equal(senderBrand('news@'+d)?.key,key);
  assert.ok(brand.src.startsWith('data:image/svg+xml,'));
  const xml=decodeURIComponent(brand.src.slice('data:image/svg+xml,'.length));
  if(key==='shein')assert.match(xml,/^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" width="\d+" height="\d+" viewBox="[\d.\s-]+"><image width="\d+" height="\d+" href="data:image\/webp;base64,UklGR[A-Za-z0-9+/=]+"\/><\/svg>$/);
  else assert.match(xml,/^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" width="24" height="24" viewBox="0 0 24 24"><path fill="#[0-9A-F]{6}" d="[MmLlHhVvCcSsQqTtAaZz0-9eE+.,\s-]+"\/><\/svg>$/);
  for(const other of [d+'.evil.example','fake-'+d,'unverified.'+d,d+'.'])assert.equal(senderBrandForDomain(other),null);
 }
 assert.equal(senderBrandForDomain('sheinnotice.com'),null);
 });
