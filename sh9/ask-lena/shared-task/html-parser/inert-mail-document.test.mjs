import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {openedText} from '../../../connect-one/mail-assisted-reply-v1.mjs';
import {createInertMailDocument} from './inert-mail-document.mjs';
const cases=JSON.parse(await readFile(new URL('./fixtures.json',import.meta.url),'utf8'));
const doc=createInertMailDocument();
const outcome=html=>{try{return openedText({body:html,bodyFormat:'html',bodyTruncated:false},doc)}catch{return null}};
test('inert parser expected text, quoted history and hidden markup removal',()=>{
 for(const [name,html,expected] of cases)assert.equal(outcome(html),expected,name);
 assert.equal(outcome('\uDC00\uDC00'),null);
});
test('adapter exposes no network, executable DOM, or unsupported selector surface',()=>{
 assert.throws(()=>doc.createElement('script'));
 const t=doc.createElement('template');t.innerHTML='<a href="https://invalid.example">Text</a>';
 const n=t.content.childNodes[0];assert.equal(n.getAttribute('href'),null);assert.throws(()=>n.matches('a[href]'));
});
if(process.argv.includes('--parity-output'))console.log('PARITY:'+JSON.stringify(cases.map(([name,html])=>[name,outcome(html)])));
