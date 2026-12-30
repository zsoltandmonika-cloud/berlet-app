import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
const spec=JSON.parse(await readFile(new URL('./rebel-lena-voice-dna-v1.json',import.meta.url),'utf8'));
test('three original comparable designs',()=>{assert.equal(spec.candidates.length,3);assert.equal(new Set(spec.candidates.map(x=>x.id)).size,3);assert.equal(new Set(spec.candidates.map(x=>x.request.prompt)).size,3);assert.ok(spec.candidates.every(x=>x.request.type==='prompt'&&x.request.model==='auto'&&x.request.script_hint===spec.sample&&x.request.script_hint.length<=2000));assert.equal(Object.values(spec.evaluation.weights).reduce((a,b)=>a+b,0),100)});
test('default runner is offline',()=>{const p=spawnSync(process.execPath,[new URL('./create-voice-candidate-v1.mjs',import.meta.url).pathname],{encoding:'utf8',env:{}});assert.equal(p.status,0,p.stderr);assert.equal(JSON.parse(p.stdout).length,3)});
test('invalid creation request is rejected before network',()=>{const p=spawnSync(process.execPath,[new URL('./create-voice-candidate-v1.mjs',import.meta.url).pathname,'--create-one','invalid','/tmp/unused'],{encoding:'utf8',env:{}});assert.notEqual(p.status,0)});
