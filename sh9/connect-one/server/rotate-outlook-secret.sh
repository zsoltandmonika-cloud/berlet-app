#!/usr/bin/env bash
# Replace only the Microsoft client secret. No secret is passed in argv or printed.
set -euo pipefail
umask 077
cd -- "$(dirname -- "$0")"
node="$HOME/.local/opt/node-v22.24.0-linux-x64/bin/node"
unit=sho-connect-one-runtime.service
sudo -n true
systemctl is-active --quiet "$unit"
read -r -s -p 'NEW Microsoft Client Secret VALUE (hidden): ' secret
printf '\n'
trap 'unset secret' EXIT
"$node" --input-type=module 3< <(printf '%s' "$secret") <<'JS'
import {readFileSync,writeFileSync,lstatSync,renameSync,mkdtempSync,rmSync} from 'node:fs';
import {homedir} from 'node:os';
import {join} from 'node:path';
const dir=join(homedir(),'.config','sho-connect-one'),file=join(dir,'outlook.env');
function protect(p,mode,directory=false){
 const s=lstatSync(p);if((directory?!s.isDirectory():!s.isFile())||s.uid!==process.getuid()||(s.mode&0o777)!==mode)throw Error('LOCAL_CONFIG_UNSAFE');
}
let tmp;
try{
 protect(dir,0o700,true);protect(file,0o600);
 const secret=readFileSync(3,'utf8');
 if(!/^[A-Za-z0-9._~+\/=-]{16,512}$/.test(secret)||/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(secret))throw Error('INVALID_VALUE_OR_SECRET_ID');
 const old=readFileSync(file,'utf8');
 const lines=old.split('\n'),idx=lines.map((l,i)=>l.startsWith('CO_OUTLOOK_CLIENT_SECRET=')?i:-1).filter(i=>i>=0);
 if(idx.length!==1||!lines.includes('CO_EXTERNAL_ORIGIN=https://sho-connect-one.duckdns.org')||!lines.includes('CO_CALLBACK_URL=https://sho-connect-one.duckdns.org/connect-one/callback'))throw Error('UNEXPECTED_CONFIGURATION');
 if(!lines.some(l=>/^CO_OUTLOOK_CLIENT_ID=[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(l)))throw Error('UNEXPECTED_CONFIGURATION');
 const replacement='CO_OUTLOOK_CLIENT_SECRET='+secret;
 if(lines[idx[0]]===replacement)throw Error('SAME_SECRET_REJECTED');
 lines[idx[0]]=replacement;
 tmp=mkdtempSync(join(dir,'.rotate-outlook-'));
 const next=join(tmp,'outlook.env');
 writeFileSync(next,lines.join('\n'),{mode:0o600,flag:'wx',flush:true});
 renameSync(next,file);
 protect(file,0o600);
 console.log('OUTLOOK_SECRET_REPLACED=PASS');
}catch(e){
 const safe=['LOCAL_CONFIG_UNSAFE','INVALID_VALUE_OR_SECRET_ID','UNEXPECTED_CONFIGURATION','SAME_SECRET_REJECTED'];
 console.error('OUTLOOK_SECRET_REPLACED=FAIL '+(safe.includes(e?.message)?e.message:'LOCAL_WRITE_FAILED'));process.exitCode=1;
}finally{if(tmp)rmSync(tmp,{recursive:true,force:true})}
JS
unset secret
sudo -n systemctl restart "$unit"
for i in {1..15}; do
 if curl --noproxy '*' -fsS --max-time 2 http://127.0.0.1:8892/connect-one/health 2>/dev/null | "$node" -e 'try{const r=JSON.parse(require("fs").readFileSync(0,"utf8"));if(r.ready!==true||r.mode!=="read-only")process.exit(1)}catch{process.exit(1)}'; then
  echo RUNTIME_RESTART=PASS
  echo MICROSOFT_SECRET_VALIDATION=PENDING_OAUTH
  exit 0
 fi
 sleep 1
done
echo RUNTIME_HEALTH_FAILED
exit 1
