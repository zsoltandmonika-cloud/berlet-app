import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {makeAudition} from './prepare-audition-v1.mjs';
const spec=JSON.parse(await readFile(new URL('./rebel-lena-voice-dna-v1.json',import.meta.url),'utf8'));
test('real GPT-Live startup schema, custom voice object and fixed sample',()=>{
 const a=makeAudition(spec,'lena-rebel-b','voice_test_fixture');
 assert.equal(a.endpoint,'wss://api.openai.com/v1/live/sessions');
 assert.equal(a.event.type,'session.start');
 assert.equal(a.event.session.model,'gpt-live-1.2');
 assert.deepEqual(a.event.session.audio.output.voice,{id:'voice_test_fixture'});
 assert.equal(a.event.session.input[0].role,'developer');
 assert.ok(a.event.session.input[0].content[0].text.endsWith(spec.sample));
 assert.equal(a.clientPolicy.maxConnectionSeconds,45);
 assert.equal(a.clientPolicy.noMicrophone,true);
 assert.equal(a.clientPolicy.noAutomaticRetry,true);
});
test('rejects unknown candidates and missing or malformed voice IDs',()=>{
 for(const id of ['',null,'marin','voice_','https://other.invalid'])assert.throws(()=>makeAudition(spec,'lena-rebel-b',id));
 assert.throws(()=>makeAudition(spec,'unknown','voice_test_fixture'));
});
test('same transcript for all variants; no credentials or tool configuration',()=>{
 for(const c of spec.candidates){const a=makeAudition(spec,c.id,'voice_test_fixture');assert.equal(a.expectedTranscript,spec.sample);assert.equal(a.event.session.delegation,undefined);assert.equal(a.event.session.tools,undefined);assert.ok(a.event.session.instructions.startsWith(c.request.prompt));}
});
