import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
test('PWA classic inline scripts parse',()=>{
 const scripts=[...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)].filter(m=>!/\bsrc\s*=/.test(m[1])&&!/\btype\s*=/.test(m[1]));
 assert.ok(scripts.length>0);
 for(const [,attrs,body] of scripts)new vm.Script(body);
});
test('Lilli runs after completed reply, only on session opt-in private route',()=>{
 const start=html.indexOf('async function proposeLilliAfterAnswer(');
 const end=html.indexOf('function setRecallOwner(',start);
 assert.ok(start>0&&end>start);
 const s=html.slice(start,end);
 for(const required of ["!lilliMemoryActive(consent)","d.engine!=='Hybrid ULC'","d.privateMode!==true","d.validation==='partial'","med||plan||intro","isProjectMemoryCommand(q)","search.committed","sessionClient?.auth.getSession()","owner!==consent.owner","eq('profile_key',profileKey)","eq('record_key','pm-sync-'+c.id)","checked.status!=='review_required'","currentOwner!==consent.owner","draft.value=c.command","if(!stillActive()||busy||draft.value.trim())"])assert.ok(s.includes(required),required);
 assert.ok(!/\.(insert|update|upsert|delete|rpc)\(/.test(s));
 assert.ok(!s.includes('form.requestSubmit'));
 assert.ok(html.indexOf('void proposeLilliAfterAnswer(search,q,d,med,plan,intro);')>html.indexOf("turns.push({intro,plan,medicalTarget:med"));
 assert.ok(html.includes('if(next!==recallOwner){clearLilliMemoryConsent();'));
 assert.ok(html.includes("$('clear').onclick=()=>{clearLilliMemoryConsent();"));
 assert.ok(html.includes('expectedOwner:search.lilliMemoryConsent.owner'));
});
