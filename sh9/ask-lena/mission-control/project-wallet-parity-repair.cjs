'use strict';
// Preserve original CSS specificity and rule order. No @scope proximity on Original.
// All generated Quiet Luxury rules and token supplement bytes remain unchanged.
const {createHash}=require('node:crypto');
const sha=x=>createHash('sha256').update(x).digest('hex');
const guard=(ok,code)=>{if(!ok)throw Error(code)};
const gate=':where(:root:not([data-sho-quiet-luxury="on"]), :root:not([data-sho-quiet-luxury="on"]) *)';
function skip(s,i){
 if(s[i]==='/'&&s[i+1]==='*'){const end=s.indexOf('*/',i+2);guard(end>=0,'PARITY_CSS_COMMENT');return end+2}
 if(s[i]==='"'||s[i]==="'"){const q=s[i++];for(;i<s.length;i++){if(s[i]==='\\'){i++;continue}if(s[i]===q)return i+1}throw Error('PARITY_CSS_STRING')}
 if(s[i]==='\\'){guard(i+1<s.length,'PARITY_CSS_ESCAPE');return i+2}
 return i;
}
function scan(s,start,stop){
 let p=0,b=0;
 for(let i=start;i<s.length;){
  const n=skip(s,i);if(n!==i){i=n;continue}
  const c=s[i];if(!p&&!b&&stop.includes(c))return i;
  if(c==='(')p++;if(c===')')p--;if(c==='[')b++;if(c===']')b--;
  guard(p>=0&&b>=0,'PARITY_CSS_BALANCE');i++;
 }
 guard(!p&&!b,'PARITY_CSS_BALANCE');return s.length;
}
function gatedSelector(s){
 const tail=s.match(/\s*$/)[0],core=s.slice(0,s.length-tail.length);
 guard(core.trim()&&!core.trim().startsWith('&'),'PARITY_SELECTOR_UNSUPPORTED');
 let p=0,b=0,at=core.length;
 for(let i=0;i<core.length;){
  const n=skip(core,i);if(n!==i){i=n;continue}
  const c=core[i];
  if(!p&&!b&&c===':'&&(/^::/.test(core.slice(i))||/^:(before|after|first-line|first-letter)\b/i.test(core.slice(i)))){at=i;break}
  if(c==='(')p++;if(c===')')p--;if(c==='[')b++;if(c===']')b--;
  if(!p&&!b&&c==='&')throw Error('PARITY_SELECTOR_NESTING');
  i++;
 }
 return core.slice(0,at)+gate+core.slice(at)+tail;
}
function selectors(s){
 let start=0,out='';
 for(;;){const end=scan(s,start,',');out+=gatedSelector(s.slice(start,end));if(end===s.length)return out;out+=',';start=end+1}
}
function originalRules(s){
 let i=0,out='';
 while(i<s.length){
  const n=skip(s,i);if(n!==i){out+=s.slice(i,n);i=n;continue}
  if(/\s/.test(s[i])){out+=s[i++];continue}
  const open=scan(s,i,'{;}');
  guard(s[open]==='{','PARITY_CSS_RULE_UNSUPPORTED');
  const header=s.slice(i,open);let close=open+1,depth=1;
  for(;close<s.length&&depth;){const n=skip(s,close);if(n!==close){close=n;continue}if(s[close]==='{')depth++;if(s[close]==='}')depth--;close++}
  guard(depth===0,'PARITY_CSS_BLOCK_UNBALANCED');
  const body=s.slice(open+1,close-1);
  if(header.startsWith('@')){
   guard(/^@(media|supports)\b/i.test(header),'PARITY_CSS_AT_RULE_UNSUPPORTED');
   out+=header+'{'+originalRules(body)+'}';
  }else{
   // Declarations are unchanged; reject nested styles or unusual brace values.
   guard(scan(body,0,'{}')===body.length,'PARITY_CSS_NESTED_RULE_UNSUPPORTED');
   out+=selectors(header)+'{'+body+'}';
  }
  i=close;
 }
 return out;
}
function buildParityRepair({aggregate,readOriginal}){
 guard(aggregate?.requestId==='MC-003'&&aggregate.kind==='M2-aggregate'&&aggregate.status==='candidate-ready'&&aggregate.releaseAuthorized===false&&aggregate.productionWrites===false&&Array.isArray(aggregate.files)&&aggregate.files.length===10,'PARITY_PARENT_INVALID');
 guard(aggregate.manifestSha256===sha(JSON.stringify(aggregate.files.map(({content,...f})=>f))),'PARITY_MANIFEST_INVALID');
 const files=aggregate.files.map(f=>{
  const before=readOriginal(f.path);
  guard(f.path.startsWith('sh9/wallet/')&&f.path.endsWith('.css')&&sha(before)===f.originalSha256&&sha(f.content)===f.sha256,'PARITY_SOURCE_HASH_MISMATCH');
  const heads=['/* MC-003 M2: mutually exclusive theme rules. */\n','/* MC-003 W5: mutually exclusive Original / Quiet Luxury. */\n'];
  const header=heads.find(h=>f.content.startsWith(h));
  guard(header,'PARITY_SCOPE_HEADER_MISSING');
  const exact=header+'@scope (:root:not([data-sho-quiet-luxury="on"])) {\n'+before+'\n}\n';
  guard(f.content.startsWith(exact),'PARITY_ORIGINAL_BYTES_MISMATCH');
  const quiet=f.content.slice(exact.length);
  guard(quiet.startsWith('@scope (:root[data-sho-quiet-luxury="on"]) {\n'),'PARITY_QUIET_SCOPE_MISSING');
  const content='/* MC-003 Original: zero-specificity theme condition. */\n'+originalRules(before)+'\n'+quiet;
  return {...f,sha256:sha(content),content};
 });
 return {...aggregate,kind:'M2-aggregate-parity-repair',parentAggregateSha256:sha(JSON.stringify(aggregate)),parentManifestSha256:aggregate.manifestSha256,repair:'original-zero-specificity-gate-v1',files,manifestSha256:sha(JSON.stringify(files.map(({content,...f})=>f))),offlineQa:'NOT_RUN'};
}
module.exports={originalRules,buildParityRepair};
