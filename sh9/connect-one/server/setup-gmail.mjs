// Owner-local credential writer. Secret input is a private FD, never argv/stdout.
import {readFileSync,writeFileSync,lstatSync,existsSync} from 'node:fs';
import {homedir} from 'node:os';
import {join} from 'node:path';
export function validateGoogleRegistration(id,secret){
 if(typeof id!=='string'||!/^[0-9]+-[A-Za-z0-9_-]+\.apps\.googleusercontent\.com$/.test(id)||id.length>512||typeof secret!=='string'||!/^[A-Za-z0-9_-]{16,512}$/.test(secret))throw Error('INVALID_GOOGLE_REGISTRATION');
 return {id,secret};
}
if(process.argv[1]&&import.meta.url===new URL('file://'+process.argv[1]).href){
 try{
  process.umask(0o077);
  const dir=join(homedir(),'.config','sho-connect-one');
  const protect=(path,isDir=false)=>{const s=lstatSync(path);if((isDir?!s.isDirectory():!s.isFile())||s.uid!==process.getuid()||(s.mode&0o077)!==0)throw Error('UNSAFE_LOCAL_PATH')};
  protect(dir,true);protect(join(dir,'outlook.env'));protect(join(dir,'database.env'));
  const file=join(dir,'gmail.env');if(existsSync(file))throw Error('GMAIL_CONFIG_EXISTS');
  const {id,secret}=validateGoogleRegistration(readFileSync(3,'utf8').trim(),readFileSync(4,'utf8').trim());
  writeFileSync(file,'CO_GMAIL_CLIENT_ID='+id+'\nCO_GMAIL_CLIENT_SECRET='+secret+'\n',{mode:0o600,flag:'wx',flush:true});
  console.log('GMAIL_CONFIG=STORED_LOCALLY');
 }catch(e){console.error('GMAIL_CONFIG=FAIL');if(['UNSAFE_LOCAL_PATH','GMAIL_CONFIG_EXISTS','INVALID_GOOGLE_REGISTRATION'].includes(e?.message))console.error(e.message);process.exitCode=1}
}
