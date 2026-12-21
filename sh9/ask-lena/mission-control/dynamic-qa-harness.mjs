// Untrusted candidate and test inputs are isolated from host and credentials.
import * as module from './candidate.mjs';
let body='';for await(const chunk of process.stdin){body+=chunk;if(body.length>200000)throw Error('INPUT_LIMIT')}
const {exportName,cases}=JSON.parse(body),fn=module[exportName],results=[];
if(typeof fn!=='function')throw Error('EXPORT_MISSING');
for(const input of cases){
 const before=JSON.stringify(input);let r;
 try{const value=fn(input);if(value===undefined||value&&typeof value.then==='function')throw Error('SYNC_JSON_REQUIRED');r={ok:true,value:JSON.parse(JSON.stringify(value))}}catch{r={ok:false}}
 r.unchanged=JSON.stringify(input)===before;results.push(r);
}
process.stdout.write(JSON.stringify(results));
