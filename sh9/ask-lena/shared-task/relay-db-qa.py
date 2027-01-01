"""Disposable PostgreSQL only. No SHO DB."""
import json,os,subprocess,pathlib,time
assert os.environ.get("SHO_RELAY_DISPOSABLE_QA")=="1"
assert os.environ.get("PGHOST")=="127.0.0.1" and os.environ.get("PGDATABASE")=="sho_relay_fixture"
ROOT=pathlib.Path(__file__).resolve().parent
def run(sql):
 p=subprocess.run(["psql","-X","-qAt","-v","ON_ERROR_STOP=1","-c",sql],capture_output=True,text=True,timeout=15)
 assert p.returncode==0,p.stderr
 return p.stdout.strip()
A="aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa"
S="bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb"
R="cccccccc-cccc-4ccc-8ccc-cccccccccccc"
T="a"*64
run("""create role anon nologin;create role authenticated nologin;create role service_role nologin bypassrls;
create role sho_connect_one_runtime nologin nobypassrls;create schema auth;
create table auth.sessions(id uuid,user_id uuid,not_after timestamptz);
create table public.hh_profile_access(user_id uuid,profile_key text);grant select on public.hh_profile_access to service_role;""")
run("insert into auth.sessions values ('%s','%s',null);insert into public.hh_profile_access values ('%s','zsolt')"%(S,A,A))
for name in ["slot","grant","gesture","relay-policy","compose-relay-policy"]:run((ROOT/(name+".review.sql")).read_text())
assert run("select has_table_privilege('sho_connect_one_runtime','sho_intelligence_private.reply_grant_v1','SELECT') or has_table_privilege('sho_connect_one_runtime','sho_intelligence_private.shared_task_v1','UPDATE') or has_table_privilege('sho_connect_one_runtime','sho_intelligence_private.reply_relay_policy_v1','UPDATE') or has_function_privilege('sho_connect_one_runtime','public.sho_reply_grant_v1(text,uuid,uuid,text,uuid,text,bigint,text,uuid)','EXECUTE')")=="f"
for role in ["anon","authenticated"]:
 assert run("select has_function_privilege('%s','sho_intelligence_private.reply_relay_issue_v1(uuid,uuid,text,uuid,text,bigint,text)','EXECUTE') or has_function_privilege('%s','public.sho_reply_relay_access_v1(uuid,uuid,text)','EXECUTE')"%(role,role))=="f"
def issue():
 deadline=int(time.time()*1000)+14000
 return json.loads(run("set role sho_connect_one_runtime;select sho_intelligence_private.reply_relay_issue_v1('%s','%s','zsolt','%s','generate',%d,'%s')"%(A,S,R,deadline,T)))
assert not issue()["ok"]
run("insert into sho_intelligence_private.reply_relay_policy_v1(owner_id,profile,enabled,global_ready) values ('%s','zsolt',true,false)"%A)
assert not issue()["ok"]
run("update sho_intelligence_private.reply_relay_policy_v1 set global_ready=true")
assert issue()["ok"]
assert not issue()["ok"]
assert json.loads(run("set role service_role;select public.sho_reply_relay_access_v1('%s','%s','zsolt')"%(A,S)))["ok"]
def access(profile):
 return json.loads(run("set role service_role;select public.sho_reply_relay_access_v1('%s','%s','%s')"%(A,S,profile)))["ok"]
assert not access("monika")
run("insert into sho_intelligence_private.reply_relay_policy_v1(owner_id,profile,enabled,global_ready) values ('%s','monika',true,true)"%A)
assert not access("monika")
run("insert into public.hh_profile_access values ('%s','monika')"%A)
assert access("monika") and access("zsolt")
run("update sho_intelligence_private.reply_relay_policy_v1 set enabled=false where profile='monika'")
assert not access("monika") and access("zsolt")
# Compose requires distinct opt-in; existing reply consent alone is insufficient.
def compose_access(profile):
 return json.loads(run("set role service_role;select public.sho_compose_relay_access_v1('%s','%s','%s')"%(A,S,profile)))["ok"]
assert not compose_access("zsolt") and not compose_access("monika")
for role in ["anon","authenticated"]:
 assert run("select has_function_privilege('%s','sho_intelligence_private.compose_relay_issue_v1(uuid,uuid,text,uuid,text,bigint,text)','EXECUTE') or has_function_privilege('%s','public.sho_compose_relay_access_v1(uuid,uuid,text)','EXECUTE')"%(role,role))=="f"
assert run("select has_table_privilege('sho_connect_one_runtime','sho_intelligence_private.compose_relay_policy_v1','UPDATE')")=="f"
run("insert into sho_intelligence_private.compose_relay_policy_v1 values ('%s','zsolt',true)"%A)
assert compose_access("zsolt") and not compose_access("monika")
deadline=int(time.time()*1000)+14000
q="set role sho_connect_one_runtime;select sho_intelligence_private.compose_relay_issue_v1('%s','%s','zsolt','dddddddd-dddd-4ddd-8ddd-dddddddddddd','generate',%d,'%s')"%(A,S,deadline,T)
assert json.loads(run(q))["ok"]
assert not json.loads(run(q))["ok"]
run("update sho_intelligence_private.compose_relay_policy_v1 set enabled=false")
assert not compose_access("zsolt") and access("zsolt")
run("delete from auth.sessions")
assert not json.loads(run("set role service_role;select public.sho_reply_relay_access_v1('%s','%s','zsolt')"%(A,S)))["ok"]
print("PASS scoped Oracle issue, disabled policy, one-use gesture, live session revocation and no broad grants")
