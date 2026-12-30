#!/usr/bin/env python3
"""Guarded monitoring-only rollout. Does not clear holds or dispatch inference."""
import contextlib, getpass, hashlib, http.cookiejar, json, os, pathlib, pwd, re
import shutil, stat, subprocess, sys, tempfile, time, urllib.error, urllib.request

HOME=pathlib.Path.home()
ROOT=HOME/".local/share/sho-mc-dynamic-v1"
STATE=HOME/".local/state"
CONF=HOME/".config/sho-mc-gauge"
UNIT="sho-mc-dynamic-v1.service"
BASE="https://raw.githubusercontent.com/zsoltandmonika-cloud/berlet-app/3618e03fd86316e4b0c54f2893711dc9d75e45de/sh9/ask-lena/mission-control/"
OLD={"personal-mission-server.mjs":"2fea22a58310dd44b8152d1ee079be59bb40f992",
 "personal-runtime-ui.mjs":"e54f06710cc1a23ec845d8de77c90ae33c029f58",
 "dynamic-missions.mjs":"e753597851e345aad2b44c4d16e0683373d8a78b",
 "index.html":"4127a5b1f40fcb925f387854a0dc88c95d479049"}
FILES={
 "oracle-gauge-installed-server-candidate.mjs":"7c62169e66da37a0e767419aaaab35282f81882f",
 "personal-runtime-ui.mjs":"5a72540989ae13a83a54019f9cf4fe94987fe09e",
 "codex-plan-gauge.mjs":"5c02edead1bc396e44110dbfabc76f6c3fa658e3",
 "codex-plan-usage-cache.mjs":"80e2eeae2451b7bc804913b41790bacc78732a38",
 "codex-plan-usage.mjs":"b83b20d3bd3484e0955405abd23bacc6f95d7007",
 "oracle-gauge-installed-server.test.mjs":"4d7b2c2eabe3be9c22600eb32aebcaa96fbd8e85",
 "personal-mission-server.test.mjs":"50d0826d28867703a8b5f0719492422285859ee5"}
REPLACE=("personal-mission-server.mjs","personal-runtime-ui.mjs")
ADD=("codex-plan-gauge.mjs","codex-plan-usage-cache.mjs","codex-plan-usage.mjs")
NEW={n:FILES[n] for n in ADD+("personal-runtime-ui.mjs",)}
NEW["personal-mission-server.mjs"]=FILES["oracle-gauge-installed-server-candidate.mjs"]
PROTECTED=("sho-mc-autonomous-controller/MC-002.json",
 "sho-mc-autonomous-controller/MC-003.json","sho-mc-provider-circuit/provider-intent.json",
 "sho-mc-project-continuations/MC-003-M4-intent.json",
 "sho-mc-project-continuations/MC-003-M4-batch-B01-intent.json")
LOCKS=("sho-mc-autonomous-controller","sho-mc-autonomous-scheduler","sho-mc-autonomy-stack")

class Hold(Exception): pass
def need(ok,code):
    if not ok: raise Hold(code)
def run(args,timeout=30,**kw):
    return subprocess.run(args,timeout=timeout,check=True,**kw)
def out(args,timeout=30,**kw):
    return run(args,timeout,capture_output=True,text=True,**kw).stdout.strip()
def blob(data):
    return hashlib.sha1(b"blob "+str(len(data)).encode()+b"\0"+data).hexdigest()
def regular(p,private=False):
    s=p.lstat()
    need(stat.S_ISREG(s.st_mode) and s.st_uid==os.getuid() and not s.st_mode&(0o077 if private else 0o022),"UNSAFE_FILE")
    return s
def checked(p,h):
    regular(p);b=p.read_bytes()
    need(blob(b)==h,"FILE_HASH_MISMATCH")
    return b
def atomic(p,b,mode=0o600):
    fd,tmp=tempfile.mkstemp(prefix=".gauge-",dir=p.parent)
    try:
        with os.fdopen(fd,"wb") as f:
            os.fchmod(f.fileno(),mode);f.write(b);f.flush();os.fsync(f.fileno())
        os.replace(tmp,p)
        d=os.open(p.parent,os.O_RDONLY)
        try: os.fsync(d)
        finally: os.close(d)
    finally:
        if os.path.exists(tmp): os.unlink(tmp)
def no_locks():
    need(not any(any((STATE/d).glob("*.lock")) for d in LOCKS),"LOCK_PRESENT")
def state_snapshot():
    records=[];hashes={}
    for rel in PROTECTED:
        p=STATE/rel;need(regular(p,True).st_size<100000,"STATE_LIMIT")
        raw=p.read_bytes();e=json.loads(raw);v=e["payload"]
        need(hashlib.sha256(v.encode()).hexdigest()==e["sha256"],"STATE_INTEGRITY_HOLD")
        records.append(json.loads(v));hashes[rel]=hashlib.sha256(raw).hexdigest()
    a,b,p,i,j=records
    need(a.get("requestId")=="MC-002" and a.get("status")=="blocked" and a.get("reason")=="PROJECT_ADAPTER_UNCERTAIN" and a.get("receipts")==[] and a.get("operation") is None,"TRAVEL_STATE_CHANGED")
    need(b.get("requestId")=="MC-003" and b.get("status")=="blocked" and b.get("reason")=="CODEX_TIMEOUT_TURN" and [v.get("phase") for v in b.get("receipts",[])]==["M1","M2","M3"] and (b.get("operation") or {}).get("phase")=="M4","WALLET_STATE_CHANGED")
    need(p.get("requestId")=="MC-003" and p.get("state")=="HOLD" and p.get("reason")=="CODEX_TIMEOUT_TURN","PROVIDER_HOLD_CHANGED")
    need(all(x.get("requestId")=="MC-003" and x.get("phase")=="M4" and x.get("productionWrites") is False and x.get("releaseAuthorized") is False for x in (i,j)),"CONTINUATION_STATE_CHANGED")
    need({p.name for p in (STATE/"sho-mc-project-continuations").glob("MC-003-M4-*")}=={"MC-003-M4-intent.json","MC-003-M4-batch-B01-intent.json"},"CHECKPOINT_SET_CHANGED")
    missions=STATE/'sho-mc-dynamic-v1'/'missions.json'
    if os.path.lexists(missions):
        need(regular(missions,True).st_size<1000000,'MISSION_STORE_LIMIT')
        raw=missions.read_bytes();m=json.loads(raw)
        need(m.get('version')==1 and m.get('missions')==[],'DYNAMIC_MISSIONS_CHANGED')
        hashes['dynamic-mission-store']=hashlib.sha256(raw).hexdigest()
    else:hashes['dynamic-mission-store']=None
    return hashes
def active():
    return subprocess.run(["systemctl","is-active","--quiet",UNIT],timeout=10).returncode==0
def pid():
    return int(out(["systemctl","show",UNIT,"--property=MainPID","--value"]))
def no_running_work():
    need(active() and pid()>1,"SERVICE_NOT_ACTIVE")
    p=pathlib.Path("/proc")/str(pid())
    need(p.stat().st_uid==os.getuid(),"SERVICE_USER_MISMATCH")
    args=p.joinpath("cmdline").read_bytes().split(b"\0");cwd=p.joinpath("cwd").resolve()
    need(b"--serve" in args and any((cwd/os.fsdecode(a)).resolve()==ROOT/"personal-mission-server.mjs" for a in args if a.endswith(b"personal-mission-server.mjs")),"SERVICE_ENTRYPOINT_MISMATCH")
    main=pid()
    for proc in pathlib.Path("/proc").iterdir():
        if not proc.name.isdigit(): continue
        try:
            if proc.stat().st_uid!=os.getuid(): continue
            s=(proc/"stat").read_text();end=s.rfind(")")
            name=s[s.index("(")+1:end];parent=int(s[end+2:].split()[1])
            try: exe=(proc/"exe").resolve().name
            except OSError: exe=""
            need(parent!=main and not any(x.lower().startswith(("codex","bwrap")) for x in (name,exe)),"ACTIVE_CHILD_OR_CODEX")
        except (FileNotFoundError,ProcessLookupError,PermissionError): continue
    no_locks()
def call(op,path,data=None,expect=200,binary=False):
    base="http://127.0.0.1:8792"
    body=None if data is None else json.dumps(data).encode()
    h={"Origin":base}
    if body is not None:h["Content-Type"]="application/json"
    req=urllib.request.Request(base+path,data=body,headers=h)
    try:r=op.open(req,timeout=12)
    except urllib.error.HTTPError as e:r=e
    with r:
        need(r.status==expect,"HTTP_STATUS_MISMATCH")
        raw=r.read(4194305);need(len(raw)<=4194304,"HTTP_BODY_LIMIT")
    return raw if binary else json.loads(raw)
@contextlib.contextmanager
def session():
    op=urllib.request.build_opener(urllib.request.ProxyHandler({}),urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()))
    call(op,"/api/missions",expect=401)
    ticket=out(["node",str(ROOT/"personal-mission-server.mjs"),"--issue-ticket"],timeout=15,cwd=ROOT)
    need(re.fullmatch(r"[A-Za-z0-9_-]{43}",ticket),"TICKET_UNVERIFIED")
    call(op,"/api/login",{"ticket":ticket})
    try:yield op
    finally:
        try:call(op,"/api/logout",{})
        except Exception:pass
def held(op):
    m=call(op,"/api/missions");p=call(op,"/api/projects")
    need(m.get("mode")=="personal-self-hosted" and m.get("productionWrites") is False and m.get("active") is None and m.get("missions")==[],"MISSION_STATE_CHANGED")
    rows=p.get("autonomy") or []
    need([(r.get("requestId"),r.get("state"),r.get("operationActive"),r.get("completedMilestones")) for r in rows]==[("MC-002","blocked",False,0),("MC-003","blocked",True,3)],"PROJECT_STATE_CHANGED")
    o=p.get("observer") or {}
    need(o.get("mode")=="development-execution" and o.get("status")=="HOLD","SCHEDULER_NOT_HOLD")
    return m
def fresh(x):
    t=time.time()*1000
    if not (x.get("source")=="codex-app-server" and x.get("status")=="observed" and x.get("plan")=="plus" and isinstance(x.get("observedAt"),int) and 0<=t-x["observedAt"]<=60000):return False
    for k,d in (("fiveHour",300),("weekly",10080)):
        w=(x.get("windows") or {}).get(k) or {}
        if not (w.get("kind")==k and w.get("windowDurationMins")==d and type(w.get("remainingPercent")) in (int,float) and 0<=w["remainingPercent"]<=100 and isinstance(w.get("resetAtMs"),int) and w["resetAtMs"]>t):return False
    return True
def stop():
    run(["sudo","-n","systemctl","stop",UNIT],timeout=120,capture_output=True)
    need(not active() and pid()==0,"STOP_UNVERIFIED")
def start():
    run(["sudo","-n","systemctl","start",UNIT],timeout=120,capture_output=True)
    need(active(),"START_UNVERIFIED")
def health():
    end=time.monotonic()+35
    while time.monotonic()<end:
        try:
            with session() as op:held(op)
            return
        except Exception:time.sleep(2)
    raise Hold("RUNTIME_HEALTH_UNVERIFIED")
def baseline():
    for n,h in OLD.items():checked(ROOT/n,h)
    for n in ADD:need(not os.path.lexists(ROOT/n),"TARGET_ALREADY_EXISTS")
    need(not os.path.lexists(CONF),"ACCOUNT_CONFIG_ALREADY_EXISTS")
def main():
    os.umask(0o077);os.environ["PATH"]=str(HOME/".local/node/bin")+":"+os.environ["PATH"]
    need(os.getuid()!=0 and sys.stdin.isatty(),"OWNER_TTY_REQUIRED")
    s=ROOT.lstat();need(stat.S_ISDIR(s.st_mode) and s.st_uid==os.getuid() and not s.st_mode&0o022,"RUNTIME_DIRECTORY_UNSAFE")
    baseline()
    need(out(["systemctl","show",UNIT,"--property=User","--value"])==pwd.getpwuid(os.getuid()).pw_name,"UNIT_USER_MISMATCH")
    need(subprocess.run(["sudo","-n","true"],capture_output=True,timeout=10).returncode==0,"SUDO_NONINTERACTIVE_REQUIRED")
    protected=state_snapshot();no_running_work()
    with session() as op:held(op)
    print("EXACT_INTERRUPTED_HOLD=PASS",flush=True)
    with tempfile.TemporaryDirectory(prefix="sho-gauge-stage-") as tmp:
        stage=pathlib.Path(tmp)
        for n,h in FILES.items():
            run(["curl","-fsS","--max-time","30",BASE+n,"-o",str(stage/n)],timeout=35,capture_output=True);checked(stage/n,h)
        for n in ("dynamic-missions.mjs","codex-source-adapter.mjs","code-qa.mjs","dynamic-qa.mjs","project-control-status.mjs","index.html"):
            regular(ROOT/n);(stage/n).symlink_to(ROOT/n)
        shutil.copyfile(stage/"oracle-gauge-installed-server-candidate.mjs",stage/"personal-mission-server.mjs")
        run(["node","--test","oracle-gauge-installed-server.test.mjs","personal-mission-server.test.mjs"],cwd=stage,timeout=60)
        print("EXACT_HOST_TESTS=PASS",flush=True)
        email=getpass.getpass("ChatGPT Plus account email (local only): ").strip()
        need(re.fullmatch(r"[^@\s]+@[A-Za-z0-9.-]+",email) and len(email)<=254,"ACCOUNT_EMAIL_INVALID")
        js='import {readFileSync} from "node:fs";import {readLocalPlanUsage} from "./codex-plan-usage.mjs";const x=await readLocalPlanUsage({expectedEmail:readFileSync(0,"utf8").trim()});console.log(JSON.stringify(x));'
        quota=json.loads(out(["node","--input-type=module","-e",js],timeout=45,cwd=stage,input=email))
        need(fresh(quota),"LOCAL_USAGE_UNVERIFIED")
        print("LOCAL_LIVE_USAGE=PASS (no inference)",flush=True)
        print("Close Mission Control pages. Only "+UNIT+" will stop/start. Both project holds remain unchanged.",flush=True)
        if input("Type GAUGE to approve this maintenance window: ").strip()!="GAUGE":
            print("CANCELLED_NO_DEPLOY");return
        baseline();no_running_work()
        with session() as op:held(op)
        need(state_snapshot()==protected,"PROTECTED_STATE_CHANGED");no_locks()
        backup=pathlib.Path(tempfile.mkdtemp(prefix="sho-mc-gauge-rollback-",dir=HOME))
        for n in REPLACE:shutil.copy2(ROOT/n,backup/n);checked(backup/n,OLD[n])
        for rel in PROTECTED:
            p=backup/rel;p.parent.mkdir(parents=True,exist_ok=True,mode=0o700);shutil.copy2(STATE/rel,p)
        print("LOCAL_ROLLBACK="+str(backup),flush=True)
        changed=False;stopped=False
        try:
            stop();stopped=True
            need(state_snapshot()==protected,"PROTECTED_STATE_CHANGED_AFTER_STOP");no_locks();baseline()
            CONF.mkdir(mode=0o700);changed=True;atomic(CONF/"owner-email",(email+"\n").encode())
            email=None
            for n,h in NEW.items():
                source=stage/("oracle-gauge-installed-server-candidate.mjs" if n=="personal-mission-server.mjs" else n)
                atomic(ROOT/n,checked(source,h))
            for n,h in NEW.items():checked(ROOT/n,h)
            start();health()
            with session() as op:
                need(blob(call(op,"/codex-plan-gauge.mjs",binary=True))==NEW["codex-plan-gauge.mjs"],"GAUGE_ASSET_MISMATCH")
                end=time.monotonic()+75;live=None
                while time.monotonic()<end:
                    x=held(op).get("codexUsage") or {}
                    if fresh(x):live=x;break
                    time.sleep(2)
                need(live is not None,"SERVICE_LIVE_USAGE_UNVERIFIED")
                print("GAUGE_5H_REMAINING="+str(live["windows"]["fiveHour"]["remainingPercent"])+"%")
                print("GAUGE_WEEKLY_REMAINING="+str(live["windows"]["weekly"]["remainingPercent"])+"%")
            need(state_snapshot()==protected,"PROTECTED_STATE_CHANGED")
            for n in OLD:
                if n not in REPLACE:checked(ROOT/n,OLD[n])
            sock=pathlib.Path("/run/sho-mc-dynamic-v1/mobile.sock");s=sock.lstat()
            need(stat.S_ISSOCK(s.st_mode) and s.st_uid==os.getuid() and s.st_mode&0o777==0o600,"PRIVATE_SOCKET_UNVERIFIED")
            need(out(["curl","-sS","--max-time","5","--unix-socket",str(sock),"-o","/dev/null","-w","%{http_code}","http://localhost/pwa-api/missions"])=="403","OWNER_GATE_UNVERIFIED")
            print("PROTECTED_PROJECT_STATE_UNCHANGED=PASS")
            print("ORACLE_GAUGE_DEPLOY=PASS")
        except BaseException as e:
            print("GAUGE_DEPLOY_HOLD="+(str(e) if isinstance(e,Hold) else type(e).__name__),flush=True)
            try:
                # Restore only our code/config. Never overwrite project records.
                if not stopped and not changed and active():
                    # No files changed: do not repeat a failed stop.
                    print('ORACLE_GAUGE_ORIGINAL_SERVICE_UNCHANGED')
                    raise Hold('ORIGINAL_SERVICE_STOP_NOT_CONFIRMED')
                need(state_snapshot()==protected,'ROLLBACK_PROJECT_STATE_CHANGED')
                no_locks()
                if active() or pid()!=0:stop()
                need(not active() and pid()==0,"ROLLBACK_STOP_UNVERIFIED")
                need(state_snapshot()==protected,'ROLLBACK_PROJECT_STATE_CHANGED_AFTER_STOP')
                if changed:
                    for n in REPLACE:atomic(ROOT/n,checked(backup/n,OLD[n]),(backup/n).stat().st_mode&0o777)
                    for n in ADD:
                        if os.path.lexists(ROOT/n):checked(ROOT/n,NEW[n]);(ROOT/n).unlink()
                    if (CONF/"owner-email").exists():(CONF/"owner-email").unlink()
                    CONF.rmdir()
                baseline()
                need(state_snapshot()==protected,"ROLLBACK_PROJECT_STATE_CHANGED");no_locks()
                start();health()
                print("ORACLE_GAUGE_ROLLBACK=PASS")
            except BaseException:
                print("ORACLE_GAUGE_ROLLBACK=MANUAL_REVIEW_REQUIRED; retain local rollback directory")
            raise Hold("DEPLOYMENT_NOT_ACCEPTED")
if __name__=="__main__":
    try:main()
    except Hold as e:print("HOLD="+str(e));sys.exit(1)
    except Exception as e:print("HOLD="+type(e).__name__);sys.exit(1)
