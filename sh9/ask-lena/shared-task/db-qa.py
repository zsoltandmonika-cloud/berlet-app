"""Disposable PostgreSQL integration QA. Never run against a SHO database."""
import concurrent.futures
import json
import os
import pathlib
import subprocess
import threading

ROOT = pathlib.Path(__file__).resolve().parent
A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa"
B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb"
R1 = "11111111-1111-4111-8111-111111111111"
R2 = "22222222-2222-4222-8222-222222222222"
WRONG = "33333333-3333-4333-8333-333333333333"
assert os.getenv("SHO_SHARED_TASK_DISPOSABLE_QA") == "1"
assert os.getenv("PGHOST") == "127.0.0.1"
assert os.getenv("PGDATABASE") == "sho_shared_task_fixture"

def psql(sql, *, expect_ok=True):
    p = subprocess.run(["psql", "-X", "-qAt", "-v", "ON_ERROR_STOP=1", "-c", sql],
                       capture_output=True, text=True, timeout=15)
    if expect_ok:
        assert p.returncode == 0, p.stderr
        return p.stdout.strip()
    assert p.returncode != 0, p.stdout
    return p.stderr

def call(op, uid=A, profile="zsolt", kind="ask", req=R1, fence=None, role="service_role"):
    fence_sql = "null" if fence is None else "'%s'::uuid" % fence
    return ("set role %s; select public.sho_lena_shared_task_v1('%s','%s','%s','%s','%s',%s);"
            % (role, op, uid, profile, kind, req, fence_sql))

def invoke(*args, **kwargs):
    return json.loads(psql(call(*args, **kwargs)))

def release(args, fence):
    return invoke("release", *args, fence=fence)

psql("""
create role anon nologin;
create role authenticated nologin;
create role service_role nologin bypassrls;
create table public.hh_profile_access(user_id uuid not null, profile_key text not null,
  primary key(user_id,profile_key));
grant select on public.hh_profile_access to service_role;
insert into public.hh_profile_access values
 ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','zsolt'),
 ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','monika');
""")
psql((ROOT / "slot.review.sql").read_text())
print("PASS disposable schema installed", flush=True)

for role in ("anon", "authenticated"):
    assert "permission denied" in psql(call("acquire", role=role), expect_ok=False)
    assert psql("select has_schema_privilege('%s','sho_intelligence_private','USAGE')" % role) == "f"
    assert psql("select has_table_privilege('%s','sho_intelligence_private.shared_task_v1','SELECT')" % role) == "f"
    assert psql("select has_table_privilege('%s','sho_intelligence_private.shared_task_v1','UPDATE')" % role) == "f"
assert psql("""select relrowsecurity and relforcerowsecurity from pg_class
 where oid='sho_intelligence_private.shared_task_v1'::regclass""") == "t"
assert psql("select count(*) from sho_intelligence_private.shared_task_v1") == "1"
print("PASS forced RLS; anonymous/authenticated RPC and direct table access denied", flush=True)

assert invoke("acquire", uid=A, profile="monika")["code"] == "denied"
assert invoke("acquire", uid=B, profile="zsolt")["code"] == "denied"
assert invoke("acquire", kind="other")["code"] == "denied"
assert invoke("acquire", fence=WRONG)["code"] == "denied"
left = (A, "zsolt", "ask", R1)
right = (B, "monika", "smart_reply", R2)
old = []
for _ in range(6):
    barrier = threading.Barrier(2)
    def contender(args):
        barrier.wait(timeout=5)
        return invoke("acquire", *args)
    with concurrent.futures.ThreadPoolExecutor(max_workers=2) as pool:
        x = pool.submit(contender, left)
        y = pool.submit(contender, right)
        results = [x.result(), y.result()]
    assert sum(r["ok"] is True for r in results) == 1, results
    win = 0 if results[0]["ok"] else 1
    assert results[1-win]["code"] == "busy"
    winner, loser = (left, right) if win == 0 else (right, left)
    fence = results[win]["fence"]
    assert release(loser, fence)["ok"] is False
    assert release(winner, WRONG)["ok"] is False
    for stale in old:
        assert release(winner, stale)["ok"] is False
    assert invoke("acquire", *loser)["code"] == "busy"
    assert release(winner, fence)["ok"] is True
    assert release(winner, fence)["ok"] is False
    old.append(fence)
print("PASS six real concurrent cross-profile/module races; exact fencing and stale release", flush=True)

g = invoke("acquire", *left)
assert g["ok"]
psql("delete from public.hh_profile_access where user_id='%s'" % A)
assert invoke("acquire", *left)["code"] == "denied"
assert invoke("acquire", *right)["code"] == "busy"
assert release(left, g["fence"])["ok"] is True
psql("insert into public.hh_profile_access values ('%s','zsolt')" % A)
print("PASS authorization withdrawal does not unlock active job; terminal release remains possible", flush=True)

psql("begin; " + call("acquire", *left) + " rollback;")
g = invoke("acquire", *right)
assert g["ok"]
assert release(right, g["fence"])["ok"]
assert psql("select count(*) from sho_intelligence_private.shared_task_v1 where fence is null") == "1"
print("PASS transaction rollback and clean final slot", flush=True)

# One-use grant database tests run in the same disposable fixture after slot QA.
import time
psql((ROOT / "grant.review.sql").read_text())
TAG="ab"*32
OTHER_TAG="cd"*32
SESSION="44444444-4444-4444-8444-444444444444"
def grant_sql(op,deadline,grant=None,uid=A,session=SESSION,profile="zsolt",request=R1,operation="generate",tag=TAG,role="service_role"):
    token="null" if grant is None else "'%s'::uuid"%grant
    return ("set role %s; select public.sho_reply_grant_v1('%s','%s','%s','%s','%s','%s',%d,'%s',%s);"
            %(role,op,uid,session,profile,request,operation,deadline,tag,token))
def gr(*args,**kwargs): return json.loads(psql(grant_sql(*args,**kwargs)))
deadline=int(time.time()*1000)+14000
for role in ("anon","authenticated"):
    assert "permission denied" in psql(grant_sql("issue",deadline,role=role),expect_ok=False)
    assert psql("select has_table_privilege('%s','sho_intelligence_private.reply_grant_v1','SELECT')"%role)=="f"
    assert psql("select has_table_privilege('%s','sho_intelligence_private.reply_grant_v1','INSERT')"%role)=="f"
assert psql("""select relrowsecurity and relforcerowsecurity from pg_class
 where oid='sho_intelligence_private.reply_grant_v1'::regclass""")=="t"
assert not gr("issue",deadline,uid=B)["ok"]
assert not gr("issue",int(time.time()*1000)-1)["ok"]
assert not gr("issue",int(time.time()*1000)+60000)["ok"]
g=gr("issue",deadline)
assert g["ok"]
gid=g["grantId"]
assert not gr("issue",deadline)["ok"]
assert gr("inspect",deadline,gid)["ok"]
assert not gr("confirm",deadline,gid)["ok"]
for kwargs in ({"session":WRONG},{"profile":"monika"},{"uid":B},{"request":R2},{"operation":"refine"},{"tag":OTHER_TAG}):
    assert not gr("redeem",deadline,gid,**kwargs)["ok"]
barrier=threading.Barrier(2)
def redeem():
    barrier.wait(timeout=5)
    return gr("redeem",deadline,gid)
with concurrent.futures.ThreadPoolExecutor(max_workers=2) as pool:
    x=pool.submit(redeem);y=pool.submit(redeem)
    results=[x.result(),y.result()]
assert sum(r["ok"] is True for r in results)==1,results
assert not gr("inspect",deadline,gid)["ok"]
assert gr("confirm",deadline,gid)["ok"]
assert not gr("redeem",deadline,gid)["ok"]
psql("delete from public.hh_profile_access where user_id='%s'"%A)
assert not gr("confirm",deadline,gid)["ok"]
assert gr("revoke",deadline,gid)["ok"]
psql("insert into public.hh_profile_access values ('%s','zsolt')"%A)
assert not gr("confirm",deadline,gid)["ok"]
assert not gr("redeem",deadline,gid)["ok"]
print("PASS one-use grant RLS/grants, scope binding, actual concurrent redemption, withdrawal and revocation",flush=True)
# Expiration/cleanup using controlled fixture time without sleeping 15 seconds.
psql("update sho_intelligence_private.reply_grant_v1 set deadline_ms=0")
assert not gr("confirm",deadline,gid)["ok"]
assert psql("select count(*) from sho_intelligence_private.reply_grant_v1")=="0"
print("PASS expired grant purged; no grant replay",flush=True)

# Original pilot claim and follow-up are independent, globally one-use.
psql((ROOT / "pilot-claim.review.sql").read_text())
psql((ROOT / "pilot-followup.review.sql").read_text())
# CI run before the hard-coded real pilot deadline; after expiry only denial
# remains testable without modifying the exact deployment SQL.
if int(time.time()) < 1798934400:
    def claim(op,uid,run,role="service_role"):
        return "set role %s; select public.%s('%s','%s');"%(role,op,uid,run)
    assert not json.loads(psql(claim("sho_smart_reply_pilot_followup_v1",A,R2)))["ok"]
    assert json.loads(psql(claim("sho_smart_reply_pilot_claim_v1",A,R1)))["ok"]
    assert not json.loads(psql(claim("sho_smart_reply_pilot_followup_v1",B,R2)))["ok"]
    assert "permission denied" in psql(claim("sho_smart_reply_pilot_followup_v1",A,R2,"authenticated"),expect_ok=False)
    barrier=threading.Barrier(2)
    def followup(run):
        barrier.wait(timeout=5)
        return json.loads(psql(claim("sho_smart_reply_pilot_followup_v1",A,run)))
    with concurrent.futures.ThreadPoolExecutor(max_workers=2) as pool:
        x=pool.submit(followup,R2);y=pool.submit(followup,WRONG)
        results=[x.result(),y.result()]
    assert sum(r["ok"] is True for r in results)==1
    assert psql("select count(*) from sho_smart_reply_pilot_private.claim_v1 where run_id='%s' and followup_run is not null"%R1)=="1"
    print("PASS original claim preserved; one same-owner concurrent HU follow-up; no browser RPC",flush=True)
else:
    print("Pilot hard deadline elapsed; live follow-up disabled",flush=True)

# Durable one-use gesture claims survive deletion of the short-lived grant.
psql((ROOT / "gesture.review.sql").read_text())
def gesture_sql(deadline,uid=A,session=SESSION,profile="zsolt",request=R1,role="service_role"):
    return "set role %s; select public.sho_reply_gesture_claim_v1('%s','%s','%s','%s',%d);"%(role,uid,session,profile,request,deadline)
def gesture(*args,**kwargs): return json.loads(psql(gesture_sql(*args,**kwargs)))
deadline=int(time.time()*1000)+14000
for role in ("anon","authenticated"):
    assert "permission denied" in psql(gesture_sql(deadline,role=role),expect_ok=False)
    assert psql("select has_table_privilege('%s','sho_intelligence_private.reply_gesture_v1','SELECT')"%role)=="f"
assert psql("select relrowsecurity and relforcerowsecurity from pg_class where oid='sho_intelligence_private.reply_gesture_v1'::regclass")=="t"
assert psql("select has_table_privilege('service_role','sho_intelligence_private.reply_gesture_v1','DELETE')")=="f"
assert not gesture(deadline,uid=B)["ok"]
assert not gesture(int(time.time()*1000)-1)["ok"]
barrier=threading.Barrier(2)
def take_gesture():
    barrier.wait(timeout=5)
    return gesture(deadline)
with concurrent.futures.ThreadPoolExecutor(max_workers=2) as pool:
    x=pool.submit(take_gesture);y=pool.submit(take_gesture)
    results=[x.result(),y.result()]
assert sum(r["ok"] is True for r in results)==1
# Grant cleanup cannot re-open the old gesture, even with a new deadline.
psql("delete from sho_intelligence_private.reply_grant_v1")
assert not gesture(int(time.time()*1000)+14000)["ok"]
assert gesture(int(time.time()*1000)+14000,request=R2)["ok"]
assert psql("select count(*) from sho_intelligence_private.reply_gesture_v1")=="2"
print("PASS durable gesture claim, real concurrent duplicate rejection, post-grant cleanup replay denied, service cannot delete",flush=True)

psql((ROOT / "image-child.review.sql").read_text())
def image_child(uid,profile,fence,role="service_role"):
    return "set role %s; select public.sho_shared_image_child_v1('%s','%s','%s')"%(role,uid,profile,fence)
root=invoke("acquire",*left)
assert root["ok"]
fence=root["fence"]
assert not json.loads(psql(image_child(B,"monika",fence)))["ok"]
assert not json.loads(psql(image_child(A,"zsolt",WRONG)))["ok"]
for role in ("anon","authenticated"):
    assert "permission denied" in psql(image_child(A,"zsolt",fence,role),expect_ok=False)
barrier=threading.Barrier(2)
def child_race():
    barrier.wait(timeout=5)
    return json.loads(psql(image_child(A,"zsolt",fence)))
with concurrent.futures.ThreadPoolExecutor(max_workers=2) as pool:
    x=pool.submit(child_race);y=pool.submit(child_race)
    assert sum(r["ok"] is True for r in [x.result(),y.result()])==1
assert invoke("acquire",*right)["code"]=="busy"
assert release(left,fence)["ok"]
assert not json.loads(psql(image_child(A,"zsolt",fence)))["ok"]
g=invoke("acquire",*left)
assert g["ok"]
assert json.loads(psql(image_child(A,"zsolt",g["fence"])))["ok"]
assert release(left,g["fence"])["ok"]
print("PASS parent image fence exact scope, concurrent one-use child, replay and stale fence denial",flush=True)
