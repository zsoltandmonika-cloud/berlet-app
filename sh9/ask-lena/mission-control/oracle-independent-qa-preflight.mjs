// Read-only acceptance for the real owner-host independent QA boundary.
// No Codex process, account credentials, network requests, service changes or project writes.
import {checkDynamic} from './dynamic-qa.mjs';
import {mkdtempSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
export const task=Object.freeze({exportName:'solve',cases:Object.freeze([
 {input:0,expected:1},{input:1,expected:3},{input:-1,expected:-1},
 {input:10,expected:21},{input:-12,expected:-23},{input:123,expected:247}
])});
export const knownGood='export function solve(n){return n*2+1}';
export const wrong='export function solve(n){return n*2+2}';
// Strict smoke-only syntax, deliberately not a general JavaScript security validator.
// Accept only a single pure affine expression over n; no imports, I/O or globals.
export function smokeSourceAllowed(s){
 return typeof s==='string'&&Buffer.byteLength(s)<=200&&
 /^export\s+function\s+solve\s*\(\s*n\s*\)\s*\{\s*return\s+(?:n\s*\*\s*2|2\s*\*\s*n)\s*\+\s*1\s*;?\s*\}\s*$/.test(s);
}
export async function independentPreflight(){
 const good=await checkDynamic(knownGood,task);
 assert.equal(good.qa,'PASS');assert.equal(good.cases,6);
 assert.equal(good.sourceSha256,createHash('sha256').update(knownGood).digest('hex'));
 let negative=false;
 try{await checkDynamic(wrong,task)}catch(e){if(e.message==='INDEPENDENT_QA_FAILED')negative=true;else throw e}
 assert.equal(negative,true,'NEGATIVE_CONTROL_FAILED');
 // Host-only canary, synthetic content. No real secrets are accessed.
 const d=mkdtempSync(join(tmpdir(),'sho-mc-host-canary-'));
 try{
  const path=join(d,'host-only.txt');writeFileSync(path,'synthetic-canary',{mode:0o600,flag:'wx'});
  const src="import {existsSync,writeFileSync} from 'node:fs';export function solve(){let readOnly=false;try{writeFileSync('/work/candidate.mjs','denied')}catch(e){readOnly=['EROFS','EACCES','EPERM'].includes(e.code)}return {hostVisible:existsSync("+JSON.stringify(path)+"),home:process.env.HOME,procVisible:existsSync('/proc/self'),readOnly}}";
  const iso=await checkDynamic(src,{exportName:'solve',cases:[{input:0,expected:{hostVisible:false,home:'/tmp',procVisible:false,readOnly:true}}]});
  assert.equal(iso.qa,'PASS');
 }finally{rmSync(d,{recursive:true,force:true})}
 return {status:'INDEPENDENT_QA_PREFLIGHT_PASS',positiveCases:good.cases,negativeControl:'PASS',hostCanaryIsolation:'PASS',inferenceDispatched:false,productionWrites:false};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 try{console.log(JSON.stringify(await independentPreflight(),null,2))}
 catch(e){console.error('HOLD='+(typeof e.message==='string'&&/^[A-Z_]+$/.test(e.message)?e.message:'QA_PREFLIGHT_FAILED'));process.exitCode=1}
}
