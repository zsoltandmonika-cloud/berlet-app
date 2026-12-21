// Immutable, reviewed task catalog. Add new profiles only with a reviewed verifier.
import {randomInt} from 'node:crypto';
export const taskId='MC-CODE-PILOT-001';
export const taskTitle='Mission Control – bizonylatösszesítő modul';
export const target='live-receipt-summary.mjs';
export const taskPrompt=`Write a standalone JavaScript ES module for SHO Mission Control named ${target}. Export exactly a function summarizeReceipts(receipts). It accepts an array with at most 24 entries, each an object with step (positive safe integer 1..24), qa ("PASS" or "FAIL"), elapsedMs (safe integer 0..86400000). Reject invalid input by throwing. Reject duplicate steps; reject arrays of length >24; reject null and nonarray. Additional object fields may be ignored. Return exactly {total,passed,failed,totalMs,completedSteps} where total is entry count, passed/failed are counts, totalMs is sum of elapsedMs of ALL entries, completedSteps is ascending list of step IDs whose qa is PASS. Do not mutate input. Do not import anything, use globals beyond ordinary JS data functions, perform I/O or execute tools. Return JSON with source string only, no markdown. The candidate is independently tested before review; no production writes.`;
export function oracle(input){
 if(!Array.isArray(input)||input.length>24)throw Error('INVALID');
 const seen=new Set(),passed=[];let totalMs=0,failed=0;
 for(const x of input){
  if(!x||typeof x!=='object'||Array.isArray(x)||!Number.isSafeInteger(x.step)||x.step<1||x.step>24||seen.has(x.step)||!['PASS','FAIL'].includes(x.qa)||!Number.isSafeInteger(x.elapsedMs)||x.elapsedMs<0||x.elapsedMs>86400000)throw Error('INVALID');
  seen.add(x.step);totalMs+=x.elapsedMs;
  if(x.qa==='PASS')passed.push(x.step);else failed++;
 }
 return {total:input.length,passed:passed.length,failed,totalMs,completedSteps:passed.sort((a,b)=>a-b)};
}
export function makeCases(){
 const cases=[[],[{step:2,qa:'PASS',elapsedMs:0},{step:1,qa:'FAIL',elapsedMs:86400000}],
  [{step:24,qa:'PASS',elapsedMs:12},{step:1,qa:'PASS',elapsedMs:5}],null,{},'bad',
  [null],[{step:0,qa:'PASS',elapsedMs:1}],[{step:25,qa:'PASS',elapsedMs:1}],
  [{step:1,qa:'pass',elapsedMs:1}],[{step:1,qa:'PASS',elapsedMs:-1}],
  [{step:1,qa:'PASS',elapsedMs:1.5}],[{step:1,qa:'PASS',elapsedMs:86400001}],
  [{step:1,qa:'PASS',elapsedMs:2},{step:1,qa:'FAIL',elapsedMs:5}],
  Array.from({length:25},(_,i)=>({step:i+1,qa:'PASS',elapsedMs:1})),
  Array.from({length:24},(_,i)=>({step:24-i,qa:'PASS',elapsedMs:86400000}))];
 for(let i=0;i<32;i++){
  const steps=Array.from({length:24},(_,k)=>k+1);
  for(let j=steps.length-1;j>0;j--){const k=randomInt(j+1);[steps[j],steps[k]]=[steps[k],steps[j]]}
  cases.push(steps.slice(0,randomInt(25)).map(step=>({step,qa:randomInt(2)?'PASS':'FAIL',elapsedMs:randomInt(86400001)})));
 }
 return cases;
}
export function expected(cases){return cases.map(input=>{try{return {ok:true,value:oracle(input),unchanged:true}}catch{return {ok:false,unchanged:true}}})}
