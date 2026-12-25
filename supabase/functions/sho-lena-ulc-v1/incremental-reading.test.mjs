import test from 'node:test';
import assert from 'node:assert/strict';
import {createIncrementalReading} from './incremental-reading.mjs';
const url='https://ifrs.example/a',sources=[{url,id:1}];
const fact='Az új előírás a pénzügyi kimutatás szerkezetét módosítja.';
const fixture=(s=fact,u=url,marked=true)=>{const text='ELŐNÉZET: '+s;return [{type:'message',content:[{type:'output_text',text,annotations:marked?[{type:'url_citation',url:u,start_index:10,end_index:text.length}]:[]}]}]};
test('Hungarian editorial sentence with real annotation, not snippets',()=>{
 const feed=createIncrementalReading({domains:['ifrs.example']});
 assert.equal(feed.addResearch(fixture(),sources),1);
 const first=feed.snapshot('Első eredmények.');assert(first.includes(fact));assert(!first.includes(url));assert(!first.includes('ELŐNÉZET:'));
 assert.equal(feed.addResearch(fixture(),sources),0);
 assert.equal(feed.snapshot('Első eredmények.'),'');
});
test('raw snippets, internal metadata, missing citations and off-domain citations rejected',()=>{
 const feed=createIncrementalReading({domains:['ifrs.example'],isPrivate:s=>s.includes('SECRET')});
 for(const out of [fixture('Crawled: today; wordlim: 200, a technical source fragment.'),fixture('turn282985search0 A hosszú, belső keresési technikai jelölés.'),fixture(fact,url,false),fixture(fact,'https://ifrs.example.evil.invalid/a'),fixture('SECRET személyes információ, amely nem jelenhet meg.'),[{type:'web_search_call',results:[{snippet:fact}]}]])assert.equal(feed.addResearch(out,sources),0);
});
test('supported claims replace tentative research; conflict retracts all',()=>{
 const feed=createIncrementalReading({domains:['ifrs.example']});feed.addResearch(fixture(),sources);
 const n={valid:true,currency:true,review:{unresolved_conflict:false,claims:[{status:'supported',requires_authority:false}]}};
 const supported='A részellenőrzés alátámasztotta a vizsgált számviteli állítást.';
 const render=x=>{assert.equal(x.review.claims[0].requires_authority,true);return 'Header:\n\n'+supported+' (Forrás 1)'};
 assert.equal(feed.review(n,sources,render),1);let s=feed.snapshot('Részellenőrzés.');assert(s.includes(supported));assert(!s.includes(fact));assert(!s.includes('(Forrás 1)'));
 assert.equal(feed.review({...n,review:{...n.review,unresolved_conflict:true}},sources,render),0);assert(!feed.snapshot('Ellentmondás.').includes(supported));
});
