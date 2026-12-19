// M0 local diagnostic only: documented Codex app-server stdio handshake.
// No turns, shell commands from model output, login automation, API-key reads,
// token extraction, remote transport or paid calls. Do not expose over HTTP.
import {spawn} from 'node:child_process';
import {resolve,isAbsolute} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createInterface} from 'node:readline';
const denied=reason=>({mode:'local-diagnostic',executionEnabled:false,liveTestPassed:false,zeroExtraCostVerified:false,reason});
export function summarizeAccount(result){
 const a=result?.account;
 if(a?.type==='chatgpt')return {...denied('LIVE_ENTITLEMENT_AND_COST_UNVERIFIED'),localAccountDetected:true,accountType:'chatgpt',planType:['plus','pro','free','go','team','business','enterprise','edu'].includes(a.planType)?a.planType:'unknown'};
 return {...denied(a?'NON_CHATGPT_ACCOUNT':'NO_ACCOUNT'),localAccountDetected:false,accountType:a?.type==='apiKey'?'apiKey':'unknown'};
}
export async function inspectTransport(child,{timeoutMs=10000}={}){
 let state='initialize',settled=false,lines=0;
 const reader=createInterface({input:child.stdout,crlfDelay:Infinity});
 // Never echo raw RPC, stderr, email, tokens or local paths.
 child.stderr?.resume();
 return new Promise(ok=>{
  const timer=setTimeout(()=>finish(denied('TIMEOUT')),timeoutMs);
  function finish(result){if(settled)return;settled=true;clearTimeout(timer);reader.close();try{child.stdin.end()}catch{}try{child.kill()}catch{}ok(result)}
  function send(message){try{child.stdin.write(JSON.stringify(message)+'\n')}catch{finish(denied('TRANSPORT_ERROR'))}}
  child.on('error',()=>finish(denied('PROCESS_UNAVAILABLE')));
  child.on('exit',()=>finish(denied('PROCESS_EXIT')));
  child.stdin.on('error',()=>finish(denied('TRANSPORT_ERROR')));
  reader.on('line',line=>{
   if(++lines>100||line.length>1024*1024)return finish(denied('PROTOCOL_LIMIT'));
   let m;try{m=JSON.parse(line)}catch{return finish(denied('PROTOCOL_ERROR'))}
   if(m?.method&&m.id!==undefined)return finish(denied('UNEXPECTED_SERVER_REQUEST'));
   if(state==='initialize'&&m?.id===1){
    if(m.error||!m.result)return finish(denied('INITIALIZE_FAILED'));
    state='account';send({method:'initialized'});send({id:2,method:'account/read',params:{refreshToken:false}});
   }else if(state==='account'&&m?.id===2){
    if(m.error||!m.result)return finish(denied('ACCOUNT_READ_FAILED'));
    finish(summarizeAccount(m.result));
   }
  });
  send({id:1,method:'initialize',params:{clientInfo:{name:'sho-mission-control',title:'SHO Mission Control diagnostic',version:'0.1.0'}}});
 });
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const binary=process.argv[2];
 if(!binary||!isAbsolute(binary)||/\.(cmd|bat|ps1)$/i.test(binary)){console.log(JSON.stringify(denied('ABSOLUTE_TRUSTED_NATIVE_CODEX_BINARY_REQUIRED')));process.exitCode=1}
 else{
  // Use only an already installed, user-selected official native Codex executable.
  // Never run an npm shim via a shell and never inject provider credentials.
  const child=spawn(binary,['app-server','--listen','stdio://'],{shell:false,stdio:['pipe','pipe','pipe'],windowsHide:true});
  console.log(JSON.stringify(await inspectTransport(child)));
 }
}
