// Runs ONLY inside the credential-free, read-only OS sandbox.
import {summarizeReceipts} from './candidate.mjs';
let body='';for await(const chunk of process.stdin){body+=chunk;if(body.length>200000)throw Error('INPUT_LIMIT')}
const cases=JSON.parse(body),results=[];
for(const input of cases){
 const before=JSON.stringify(input);let r;
 try{const value=summarizeReceipts(input);r={ok:true,value}}catch{r={ok:false}}
 r.unchanged=JSON.stringify(input)===before;results.push(r);
}
process.stdout.write(JSON.stringify(results));
