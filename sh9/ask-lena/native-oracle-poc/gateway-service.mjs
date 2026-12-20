import { homedir } from 'node:os';
import { join } from 'node:path';
import { lstat, chmod, unlink } from 'node:fs/promises';
import { createCredentialEncryption } from '../credential-encryption.mjs';
import { gateway } from './gateway-core.mjs';

async function main(){
  if(process.platform!=='linux'||process.getuid()===0)throw Error('UNSAFE_USER');
  process.umask(0o077);
  const runtime='/run/sho-native-gateway';
  const info=await lstat(runtime);
  if(!info.isDirectory()||info.uid!==process.getuid()||(info.mode&0o077))throw Error('UNSAFE_RUNTIME');
  const socket=join(runtime,'gateway.sock');
  try{
    const old=await lstat(socket);
    if(!old.isSocket()||old.uid!==process.getuid())throw Error('UNSAFE_SOCKET');
    await unlink(socket);
  }catch(e){if(e.code!=='ENOENT')throw e;}
  const home=homedir();
  const {createChatGPT}=await import(join(home,'sign-in-with-chatgpt-devkit/packages/local/dist/index.js'));
  const credentialEncryption=createCredentialEncryption();
  if(!await credentialEncryption.isAvailable())throw Error('ENCRYPTION_HOLD');
  const sdk=createChatGPT({appName:'SHO Native Bridge Local Test',appId:'sho-native-bridge-local-test',redirectPort:0,sendHostId:true,storageDir:join(home,'.config/sho-runtime/siwc'),credentialEncryption});
  const session=await sdk.getSession();
  if(session.status!=='connected'||!session.sharing)throw Error('AUTH_HOLD');
  const server=gateway(sdk);
  await new Promise((ok,no)=>{server.once('error',no);server.listen(socket,ok);});
  await chmod(socket,0o600);
  console.log('SHO_GATEWAY=READY PRIVATE_SOCKET=YES');
  const stop=()=>{server.closeAllConnections();server.close(()=>process.exit(0));};
  process.once('SIGTERM',stop);process.once('SIGINT',stop);
}
main().catch(()=>{console.error('SHO_GATEWAY=HOLD');process.exitCode=1;});
