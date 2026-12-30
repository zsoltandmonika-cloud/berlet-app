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
