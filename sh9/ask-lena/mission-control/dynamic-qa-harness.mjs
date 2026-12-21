// Untrusted candidate and test inputs are isolated from host and credentials.
import * as module from './candidate.mjs';
let body='';for await(const chunk of process.stdin){body+=chunk;if(body.length>200000)throw Error('INPUT_LIMIT')}
const {exportName,cases}=JSON.parse(body),fn=module[exportName],results=[];
if(typeof fn!=='function')throw Error('EXPORT_MISSING');
function json(v,depth=0){
 if(depth>16)throw Error('JSON_LIMIT');
 if(v===null||typeof v==='string'||typeof v==='boolean'||typeof v==='number'&&Number.isFinite(v))return;
 if(Array.isArray(v)){for(let i=0;i<v.length;i++){if(!Object.hasOwn(v,i))throw Error('NON_JSON');json(v[i],depth+1)}return}
 if(v&&typeof v==='object'&&Object.getPrototypeOf(v)===Object.prototype){for(const x of Object.values(v))json(x,depth+1);return}
 throw Error('NON_JSON');
}
for(const input of cases){
 const before=JSON.stringify(input);let r,value,threw=false;
 try{value=fn(input)}catch{threw=true}
 if(threw)r={ok:false};else{try{json(value);r={ok:true,value:JSON.parse(JSON.stringify(value))}}catch{r={ok:false,invalidReturn:true}}}
 r.unchanged=JSON.stringify(input)===before;results.push(r);
}
process.stdout.write(JSON.stringify(results));
