// Owner-local registration setup. No provider calls, activation, or secret logging.
// Read the secret from a private file descriptor; never from argv or environment.
import {readFileSync,writeFileSync,lstatSync,existsSync} from 'node:fs';
import {homedir} from 'node:os';
import {join} from 'node:path';
const dir=join(homedir(),'.config','sho-connect-one');
const origin='https://sho-gateway-vnic.tailc7adb7.ts.net:8443';
function protect(path,isDir=false){
 const s=lstatSync(path);if((isDir?!s.isDirectory():!s.isFile())||s.uid!==process.getuid()||(s.mode&0o077)!==0)throw Error('UNSAFE_LOCAL_PATH');
}
try{
 process.umask(0o077);protect(dir,true);protect(join(dir,'database.env'));
 const file=join(dir,'outlook.env');
 if(existsSync(file))throw Error('OUTLOOK_CONFIG_EXISTS');
 const id=readFileSync(3,'utf8').trim(),secret=readFileSync(4,'utf8').trim();
 if(!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id)||!/^[A-Za-z0-9._~+\/=-]{16,512}$/.test(secret))throw Error('INVALID_MICROSOFT_REGISTRATION');
 // Supabase public config is read from the same existing SHO repository, never a service-role key.
 const publicConfig=readFileSync(5,'utf8');
 if(!publicConfig.includes('https://vhsrupphzcjkdrusonzh.supabase.co'))throw Error('WRONG_PROJECT');
 const key=publicConfig.match(/\bpublishableKey\s*:\s*["'](sb_publishable_[A-Za-z0-9_-]+)["']/)?.[1];
 if(!key)throw Error('PUBLISHABLE_KEY_MISSING');
 const shoOrigin=process.env.CO_SETUP_SHO_ORIGIN;
 const u=new URL(shoOrigin);
 if(u.origin!==shoOrigin||u.protocol!=='https:'||u.username||u.password||u.hostname!=='zsoltandmonika-cloud.github.io')throw Error('UNEXPECTED_SHO_ORIGIN');
 writeFileSync(file,[
  'CO_EXTERNAL_ORIGIN='+origin,
  'CO_SHO_ORIGIN='+shoOrigin,
  'CO_CALLBACK_URL='+origin+'/connect-one/callback',
  'CO_SUPABASE_PUBLISHABLE_KEY='+key,
  'CO_OUTLOOK_CLIENT_ID='+id,
  'CO_OUTLOOK_CLIENT_SECRET='+secret
 ].join('\n')+'\n',{mode:0o600,flag:'wx',flush:true});
 console.log('OUTLOOK_CONFIG=STORED_LOCALLY\nLIVE_OAUTH=DISABLED');
}catch(e){
 const safe=['UNSAFE_LOCAL_PATH','OUTLOOK_CONFIG_EXISTS','INVALID_MICROSOFT_REGISTRATION','WRONG_PROJECT','PUBLISHABLE_KEY_MISSING','UNEXPECTED_SHO_ORIGIN'];
 console.error('OUTLOOK_CONFIG=FAIL');if(safe.includes(e?.message))console.error(e.message);process.exitCode=1;
}
