import {homedir} from 'node:os';
import {join} from 'node:path';
import {lstat,chmod,unlink} from 'node:fs/promises';
import {createCredentialEncryption} from '../credential-encryption.mjs';
import {gateway} from './unified-gateway-core.mjs';

async function main(){
  if(process.platform!=='linux'||process.getuid()===0)throw Error('UNSAFE_USER');
  process.umask(0o077);
  const runtime='/run/sho-native-gateway-v2',home=homedir();
  const info=await lstat(runtime);
  if(!info.isDirectory()||info.uid!==process.getuid()||(info.mode&0o077))throw Error('UNSAFE_RUNTIME');
  const socket=join(runtime,'gateway.sock');
  try{
    const old=await lstat(socket);
    if(!old.isSocket()||old.uid!==process.getuid())throw Error('UNSAFE_SOCKET');
    await unlink(socket);
  }catch(e){if(e.code!=='ENOENT')throw e;}
  const encryption=createCredentialEncryption();
  if(!await encryption.isAvailable())throw Error('ENCRYPTION_HOLD');
  const local=join(home,'sign-in-with-chatgpt-devkit/packages/local');
  const engines={};
  for(const [mode,dir] of Object.entries({text:'dist',web:'.sho-native-v2-web-e39183d',visual:'.sho-native-v2-visual-e39183d'})){
    const {createChatGPT}=await import(join(local,dir,'index.js'));
    engines[mode]=createChatGPT({appName:'SHO Native Bridge Local Test',appId:'sho-native-bridge-local-test',redirectPort:0,sendHostId:true,storageDir:join(home,'.config/sho-runtime/siwc'),credentialEncryption:encryption});
  }
  const session=await engines.text.getSession();
  if(session.status!=='connected'||!session.sharing)throw Error('AUTH_HOLD');
  const server=gateway(engines,{timeoutMs:120000});
  await new Promise((ok,no)=>{server.once('error',no);server.listen(socket,ok);});
  await chmod(socket,0o600);
  console.log('UNIFIED_GATEWAY_V2=READY PRIVATE_SOCKET=YES');
  const stop=()=>{server.closeAllConnections();server.close(()=>process.exit(0));};
  process.once('SIGTERM',stop);process.once('SIGINT',stop);
}
main().catch(e=>{console.error('UNIFIED_GATEWAY_V2=HOLD CODE='+(typeof e?.message==='string'&&/^[A-Z_]{1,60}$/.test(e.message)?e.message:'CHECK_CONFIGURATION'));process.exitCode=1;});
