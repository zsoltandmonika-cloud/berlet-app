import {homedir} from 'node:os';
import {join} from 'node:path';
import {mkdtemp,cp,readFile,writeFile,rm,rename,lstat} from 'node:fs/promises';
import {patch,selfTest} from './unified-sdk-adapter.mjs';

await selfTest();
if(process.platform!=='linux'||process.getuid()===0)throw Error('UNSAFE_USER');
process.umask(0o077);
const local=join(homedir(),'sign-in-with-chatgpt-devkit/packages/local');
for(const mode of ['web','visual']){
  const target=join(local,'.sho-native-v2-'+mode+'-e39183d');
  const path=join(local,'dist','responses.js');
  const expected=patch(await readFile(path,'utf8'),mode);
  try{
    const info=await lstat(target);
    if(!info.isDirectory()||info.isSymbolicLink()||info.uid!==process.getuid()||(info.mode&0o077))throw Error('UNSAFE_SDK_COPY');
    if(await readFile(join(target,'responses.js'),'utf8')!==expected)throw Error('SDK_COPY_MISMATCH');
    await import(join(target,'index.js'));
    continue;
  }catch(e){if(e.code!=='ENOENT')throw e;}
  const stage=await mkdtemp(join(local,'.sho-native-v2-stage-'));
  try{
    await cp(join(local,'dist'),stage,{recursive:true});
    await writeFile(join(stage,'responses.js'),expected);
    await import(join(stage,'index.js'));
    await rename(stage,target);
  }finally{await rm(stage,{recursive:true,force:true});}
}
console.log('PERSISTENT_SDK_COPIES=READY');
