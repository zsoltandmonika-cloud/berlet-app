// Owner-local launch entry. Never expose this loopback service through a public proxy.
// The native gateway is text-only here. Coding dispatch stays disabled until an
// independently verified trusted execution/QA adapter is installed.
import {lstatSync,readFileSync,realpathSync} from 'node:fs';
import {resolve,isAbsolute} from 'node:path';
import {createNativeLocalClient} from './native-local-client.mjs';
import {createLocalService} from './local-service.mjs';

export function readOwnerPolicy(path,now=Date.now()){
 if(process.platform==='win32'||typeof path!=='string'||!isAbsolute(path)||realpathSync(path)!==resolve(path))throw Error('PRIVATE_HOST_POLICY_REQUIRED');
 const st=lstatSync(path);if(!st.isFile()||st.uid!==process.getuid()||(st.mode&0o777)!==0o600||st.size>8192)throw Error('PRIVATE_HOST_POLICY_REQUIRED');
 const p=JSON.parse(readFileSync(path,'utf8'));
 if(p.version!==1||p.approved!==true||p.personalLocalRuntime!==true||p.planEntitlement!==true||p.zeroExtraCost!==true||!Number.isSafeInteger(p.expiresAt)||p.expiresAt<=now||p.expiresAt>now+86400000||!Array.isArray(p.missionIds)||p.missionIds.length<1||p.missionIds.length>100||p.missionIds.some(x=>typeof x!=='string'||!/^m-[a-zA-Z0-9_-]{1,98}$/.test(x)))throw Error('HOST_ENTITLEMENT_OR_COST_NOT_VERIFIED');
 return p;
}
async function main(){
 const action=process.argv[2]??'--check';
 if(action==='--check'){
  const health=await createNativeLocalClient({authorize:()=>null}).health();
  console.log(JSON.stringify({transport:health.ready?'READY':'HOLD',busy:health.busy,inference:'NOT_RUN',currentEntitlement:'NOT_VERIFIED',codingDispatch:'DISABLED',publicListener:false}));
  return;
 }
 if(action!=='--serve')throw Error('INVALID_LAUNCH_MODE');
 const policyPath=process.env.SHO_MC_NATIVE_POLICY_FILE;
 // This is an operator attestation after actual entitlement/cost checks,
 // not automatic proof from socket health. Recheck on every request.
 let chatClient;
 if(policyPath){
  readOwnerPolicy(policyPath);
  chatClient=createNativeLocalClient({authorize({purpose,missionId}){
   const p=readOwnerPolicy(policyPath);
   return purpose==='project-chat'&&p.missionIds.includes(missionId)?p:null;
  }});
 }
 const port=Number(process.env.SHO_MC_PORT??8787);
 if(!Number.isInteger(port)||port<1024||port>65535)throw Error('INVALID_LOCAL_PORT');
 const service=createLocalService({directory:process.env.SHO_MC_DATA_DIR,token:process.env.SHO_MC_LOCAL_TOKEN,chatClient});
 try{await service.listen(port)}catch(e){await service.close();throw e}
 console.log(JSON.stringify({localService:'LISTENING',address:'127.0.0.1',port,chatAdapterConfigured:!!chatClient,codingDispatch:'DISABLED',publicListener:false,hostedPWA:'NOT_CONNECTED'}));
 for(const sig of ['SIGINT','SIGTERM'])process.once(sig,async()=>{await service.close();process.exit(0)});
}
if(process.argv[1]&&resolve(process.argv[1])===realpathSync(new URL(import.meta.url)))main().catch(()=>{console.error('MISSION_CONTROL_START_HOLD');process.exitCode=1});
