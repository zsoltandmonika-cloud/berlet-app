#!/usr/bin/env bash
# Read-only preflight for the approved Build 75 backend. No service restart,
# credential changes, family record output or production checkout change.
set -Eeuo pipefail
umask 077
cd "$HOME/sho-connect-one"
baseline=920c67cf389e29c7e5528c281845ca491bc3fd2d
target=bd8709285cd5dc61b0ce2510f19c0527a880eddb
node="$HOME/.local/opt/node-v22.24.0-linux-x64/bin/node"
old="$(git rev-parse HEAD)"
[[ "$old" == "$baseline" || "$old" == "$target" ]] || { echo UNEXPECTED_BASELINE; exit 2; }
test -z "$(git status --porcelain --untracked-files=no)" || { echo TRACKED_WORKTREE_NOT_CLEAN; exit 2; }
git cat-file -e "$target^{commit}"
git merge-base --is-ancestor "$baseline" "$target"
test -x "$node"
systemctl is-active --quiet sho-connect-one-runtime.service
curl --noproxy '*' -fsS --max-time 5 http://127.0.0.1:8892/connect-one/health |
 "$node" -e 'const r=JSON.parse(require("fs").readFileSync(0,"utf8"));if(r.service!=="connect-one"||r.ready!==true||r.mode!=="mail-write-pilot")process.exit(1)'
echo BASELINE_HEALTH=PASS
cd sh9/connect-one/server
"$node" --env-file="$HOME/.config/sho-connect-one/database.env" --input-type=module <<'JS'
import {Pool} from 'pg';
import {readFileSync} from 'node:fs';
const e=process.env;
const pool=new Pool({host:e.CO_DB_HOST,port:5432,database:'postgres',user:e.CO_DB_USER,password:e.CO_DB_PASSWORD,ssl:{ca:readFileSync(e.CO_DB_CA_FILE,'utf8'),rejectUnauthorized:true},max:1,connectionTimeoutMillis:10000,statement_timeout:20000});
let c;
const count=async()=>Number((await c.query('SELECT count(owner_user_id) AS n FROM public.sho_connect_one_family_dates_v1')).rows[0].n);
const requireTrue=(v,code)=>{if(!v)throw Error(code)};
try{
 c=await pool.connect();
 requireTrue((await c.query('SELECT current_user AS role')).rows[0].role==='sho_connect_one_runtime','WRONG_RUNTIME_ROLE');
 await c.query('BEGIN READ ONLY');
 for(const profile of ['z','m']){
  await c.query("SELECT set_config('sho.widget_key_hash','invalid',true),set_config('sho.widget_profile',$1,true)",[profile]);
  requireTrue(await count()===0,'INVALID_LEASE_NOT_DENIED');
  const r=await c.query("SELECT set_config('sho.widget_key_hash',w.key_hash,true) FROM sho_connect_one_private.widget_devices w WHERE w.profile=$1 AND w.show_titles AND w.expires_at>clock_timestamp() AND sho_connect_one_private.widget_session_allowed(w.owner_id,w.session_id,'z') AND sho_connect_one_private.widget_session_allowed(w.owner_id,w.session_id,'m') LIMIT 1",[profile]);
  requireTrue(r.rowCount===1,'NO_ELIGIBLE_LEASE_'+profile);
  requireTrue(await count()>0,'NO_VISIBLE_FAMILY_ROWS_'+profile);
  const foreign=await c.query("SELECT count(f.owner_user_id) AS n FROM public.sho_connect_one_family_dates_v1 f WHERE NOT EXISTS (SELECT 1 FROM sho_connect_one_private.widget_devices w WHERE w.owner_id=f.owner_user_id AND w.key_hash=current_setting('sho.widget_key_hash',true) AND w.profile=current_setting('sho.widget_profile',true))");
  requireTrue(Number(foreign.rows[0].n)===0,'FOREIGN_OWNER_NOT_DENIED');
  await c.query("SELECT set_config('sho.widget_profile',$1,true)",[profile==='z'?'m':'z']);
  requireTrue(await count()===0,'WRONG_PROFILE_NOT_DENIED');
  await c.query("SELECT set_config('sho.widget_key_hash','',true)");
  requireTrue(await count()===0,'CLEARED_LEASE_NOT_DENIED');
  console.log('FAMILY_RLS_'+profile.toUpperCase()+'=PASS');
 }
 await c.query('ROLLBACK');
 console.log('RUNTIME_ROLE_QA=PASS');
}catch(err){
 if(c)await c.query('ROLLBACK').catch(()=>{});
 console.error('RUNTIME_ROLE_QA=FAIL '+(err.code||(/^[A-Z_]+[zm]?$/.test(err.message)?err.message:'UNEXPECTED_ERROR')));
 process.exitCode=1;
}finally{c?.release();await pool.end()}
JS
echo PREFLIGHT=PASS_NO_DEPLOYMENT
