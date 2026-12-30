#!/usr/bin/env python3
"""Archive the legacy Mission Control execution state; no permanent deletion.
The private cloud registry was archived separately. No inference, no project re-arm,
no changes to app source, keys, other services or database from this helper.
"""
import contextlib, hashlib, http.cookiejar, json, os, pathlib, pwd, re, shutil
import stat, subprocess, sys, tempfile, time, urllib.error, urllib.request
H=pathlib.Path.home(); STATE=H/".local/state"; ROOT=H/".local/share/sho-mc-dynamic-v1"
UNIT="sho-mc-dynamic-v1.service"; SERVER=ROOT/"personal-mission-server.mjs"
POLICY=H/".config/sho-mc-independent-sources/owner-plan-policy.json"
BASE="https://raw.githubusercontent.com/zsoltandmonika-cloud/berlet-app/6f34a91ccf7ebed1eb0da51ada4c8a36f617ac15/sh9/ask-lena/mission-control/"
OLD={"personal-mission-server.mjs":"2fea22a58310dd44b8152d1ee079be59bb40f992","personal-runtime-ui.mjs":"e54f06710cc1a23ec845d8de77c90ae33c029f58","dynamic-missions.mjs":"e753597851e345aad2b44c4d16e0683373d8a78b","index.html":"4127a5b1f40fcb925f387854a0dc88c95d479049"}
NEW="9df35d6261776c0cade5bf18a26c127e816dd819"
TEST="998b0a0e5bc5c11ad6abee76d5381dbcc8ae9b87"
EXACT={"sho-mc-autonomy-stack","sho-mc-provider-circuit","sho-mc-candidate-observations","sho-mc-independent-sources","sho-mc-independent-acceptance","sho-mc-dynamic-v1"}
# These are the observed legacy root-level lock markers, not directories.
LEGACY_LOCKS={"sho-mc-m1-offline-preflight.lock","sho-mc-project-execution-deploy.lock","sho-mc-qa-v2-upgrade.lock"}
PREFIX=("sho-mc-project-","sho-mc-autonomous-","sho-mc-autonomy-","sho-mc-wallet-","sho-mc-travel-","sho-mc-candidate-","sho-mc-m1-preflight.")
PROTECTED=("sho-mc-autonomous-controller/MC-002.json","sho-mc-autonomous-controller/MC-003.json","sho-mc-provider-circuit/provider-intent.json","sho-mc-project-continuations/MC-003-M4-intent.json","sho-mc-project-continuations/MC-003-M4-batch-B01-intent.json")
class Hold(Exception):pass
def need(ok,why):
    if not ok:raise Hold(why)
def run(args,timeout=30,**kw):return subprocess.run(args,timeout=timeout,check=True,**kw)
def out(args,timeout=30,**kw):return run(args,timeout,capture_output=True,text=True,**kw).stdout.strip()
def blob(b):return hashlib.sha1(b"blob "+str(len(b)).encode()+b"\0"+b).hexdigest()
def regular(p):
    s=p.lstat();need(stat.S_ISREG(s.st_mode) and s.st_uid==os.getuid() and not s.st_mode&0o022,"UNSAFE_FILE");return s
def checked(p,h):
    regular(p);b=p.read_bytes();need(blob(b)==h,"BASELINE_HASH_MISMATCH");return b
def atomic(p,b,mode=0o600):
    fd,tmp=tempfile.mkstemp(prefix=".mc-clean-",dir=p.parent)
    try:
        with os.fdopen(fd,"wb") as f:os.fchmod(f.fileno(),mode);f.write(b);f.flush();os.fsync(f.fileno())
        os.replace(tmp,p)
    finally:
        if os.path.exists(tmp):os.unlink(tmp)
def base_check():
    for n,h in OLD.items():checked(ROOT/n,h)
def active():return subprocess.run(["systemctl","is-active","--quiet",UNIT],timeout=10).returncode==0
def pid():return int(out(["systemctl","show",UNIT,"--property=MainPID","--value"]))
def selected():
    paths=[]
    for p in sorted(STATE.iterdir()):
        if p.name not in EXACT and p.name not in LEGACY_LOCKS and not p.name.startswith(PREFIX):continue
        s=p.lstat()
        expected_type=stat.S_ISREG(s.st_mode) if p.name in LEGACY_LOCKS else stat.S_ISDIR(s.st_mode)
        need(expected_type and s.st_uid==os.getuid() and not s.st_mode&0o077,"STATE_ENTRY_UNSAFE:"+p.name)
        paths.append(p)
    if os.path.lexists(POLICY):
        s=regular(POLICY);need(not s.st_mode&0o077,"POLICY_FILE_UNSAFE");paths.append(POLICY)
    return paths
def verify_holds():
    vals=[];hashes=[]
    for rel in PROTECTED:
        p=STATE/rel;s=regular(p);need(s.st_size<=100000 and not s.st_mode&0o077,"PROTECTED_STATE_UNSAFE")
        raw=p.read_bytes();e=json.loads(raw);v=e["payload"]
        need(hashlib.sha256(v.encode()).hexdigest()==e["sha256"],"PROTECTED_DIGEST_MISMATCH")
        vals.append(json.loads(v));hashes.append(hashlib.sha256(raw).hexdigest())
    a,b,p,i,j=vals
    need(a.get("requestId")=="MC-002" and a.get("status")=="blocked" and a.get("reason")=="PROJECT_ADAPTER_UNCERTAIN" and a.get("receipts")==[] and not a.get("operation"),"TRAVEL_STATE_CHANGED")
    need(b.get("requestId")=="MC-003" and b.get("status")=="blocked" and b.get("reason")=="CODEX_TIMEOUT_TURN" and [v.get("phase") for v in b.get("receipts",[])]==["M1","M2","M3"] and (b.get("operation") or {}).get("phase")=="M4","WALLET_STATE_CHANGED")
    need(p.get("requestId")=="MC-003" and p.get("state")=="HOLD" and p.get("reason")=="CODEX_TIMEOUT_TURN","PROVIDER_STATE_CHANGED")
    need(all(x.get("requestId")=="MC-003" and x.get("phase")=="M4" for x in (i,j)),"INTENT_CHANGED")
    need({p.name for p in (STATE/"sho-mc-project-continuations").glob("MC-003-M4-*")}=={"MC-003-M4-intent.json","MC-003-M4-batch-B01-intent.json"},"CHECKPOINT_SET_CHANGED")
    m=STATE/"sho-mc-dynamic-v1/missions.json"
    if m.exists():
        regular(m);d=json.loads(m.read_text());need(d.get("version")==1 and d.get("missions")==[],"DYNAMIC_MISSIONS_NOT_EMPTY")
        hashes.append(hashlib.sha256(m.read_bytes()).hexdigest())
    else:hashes.append(None)
    return hashes
# Privileged helper is strictly read-only, scoped to the owner's processes.
# It returns only a fixed status and never outputs command lines or file paths.
PROC_CHECK = r'''
import json, os, pathlib, sys
x=json.load(sys.stdin)
uid=x["uid"]; main=x["main"]; roots=x["roots"]
def within(target,root):
    return target==root or target.startswith(root+"/") or target==root+" (deleted)"
def stop(code):
    print(code);sys.exit(1)
for p in pathlib.Path("/proc").iterdir():
    if not p.name.isdigit() or int(p.name)==os.getpid():continue
    try:
        if p.stat().st_uid!=uid:continue
        s=(p/"stat").read_text();end=s.rfind(")")
        name=s[s.index("(")+1:end];parent=int(s[end+2:].split()[1])
        try:exe=os.path.basename(os.readlink(p/"exe"))
        except (FileNotFoundError,ProcessLookupError):exe=""
        if any(v.lower().startswith(("codex","bwrap")) for v in (name,exe)) or (main and parent==main):
            stop("ACTIVE_CHILD_OR_CODEX")
        links=[p/"cwd",*list((p/"fd").iterdir())]
        for link in links:
            try:target=os.readlink(link)
            except (FileNotFoundError,ProcessLookupError):continue
            if any(within(target,root) for root in roots):stop("ARCHIVE_PATH_IN_USE")
    except (FileNotFoundError,ProcessLookupError):continue
    except PermissionError:stop("OWNER_PROCESS_INSPECTION_DENIED")
print("PROC_READONLY_PASS")
'''
def check_owner_processes(targets,main):
    result=subprocess.run(["sudo","-n","/usr/bin/python3","-I","-c",PROC_CHECK],
        input=json.dumps({"uid":os.getuid(),"main":main,"roots":[str(p) for p in targets]}),
        text=True,capture_output=True,timeout=30)
    code=result.stdout.strip()
    if result.returncode==0 and code=="PROC_READONLY_PASS":return
    if code in ("ACTIVE_CHILD_OR_CODEX","ARCHIVE_PATH_IN_USE","OWNER_PROCESS_INSPECTION_DENIED"):
        raise Hold(code)
    raise Hold("PRIVILEGED_READONLY_INSPECTION_UNVERIFIED")
def no_work(require_service=True):
    main=pid()
    if require_service:
        need(active() and main>1,"SERVICE_NOT_ACTIVE")
        p=pathlib.Path("/proc")/str(main);need(p.stat().st_uid==os.getuid(),"SERVICE_USER_MISMATCH")
        a=(p/"cmdline").read_bytes().split(b"\0");cwd=(p/"cwd").resolve()
        need(b"--serve" in a and any((cwd/os.fsdecode(x)).resolve()==SERVER for x in a if x.endswith(b"personal-mission-server.mjs")),"SERVICE_ENTRYPOINT_MISMATCH")
    else:need(not active() and main==0,"SERVICE_NOT_STOPPED")
    for p in pathlib.Path("/proc").iterdir():
        if not p.name.isdigit():continue
        try:
            if p.stat().st_uid!=os.getuid():continue
            s=(p/"stat").read_text();end=s.rfind(")");name=s[s.index("(")+1:end];parent=int(s[end+2:].split()[1])
            try:exe=(p/"exe").resolve().name
            except OSError:exe=""
            need(not any(x.lower().startswith(("codex","bwrap")) for x in (name,exe)) and (not main or parent!=main),"ACTIVE_CHILD_OR_CODEX")
        except (FileNotFoundError,ProcessLookupError,PermissionError):continue
    targets=selected()
    # Do not mistake an old top-level marker for a directory or a live lock.
    # Check every selected legacy marker for an OS advisory lock, and check
    # owner processes for open handles or working directories in the archive set.
    import fcntl
    for p in targets:
        if p.name in LEGACY_LOCKS:
            fd=os.open(p,os.O_RDONLY|os.O_NOFOLLOW)
            try:
                try:fcntl.flock(fd,fcntl.LOCK_EX|fcntl.LOCK_NB)
                except BlockingIOError:raise Hold("LEGACY_LOCK_IN_USE:"+p.name)
                finally:fcntl.flock(fd,fcntl.LOCK_UN)
            finally:os.close(fd)
            need(time.time()-p.stat().st_mtime>3600,"LEGACY_LOCK_RECENT:"+p.name)
        elif p.is_dir():
            need(not any(p.glob("*.lock")),"PROJECT_LOCK_PRESENT:"+p.name)
    check_owner_processes(targets,main)
    rows=out(["systemctl","list-units","--all","--type=service","--no-legend","--plain","sho-mc-*"])
    for row in rows.splitlines():
        c=row.split()
        if len(c)>=3 and c[0].startswith(("sho-mc-project-","sho-mc-autonomous-","sho-mc-autonomy-","sho-mc-wallet-","sho-mc-candidate-","sho-mc-travel-")):
            need(c[2] not in ("active","activating","deactivating","reloading"),"OTHER_PROJECT_SERVICE_ACTIVE:"+c[0])
def request(op,path,data=None,expect=200):
    base="http://127.0.0.1:8792";body=None if data is None else json.dumps(data).encode();headers={"Origin":base}
    if body is not None:headers["Content-Type"]="application/json"
    req=urllib.request.Request(base+path,data=body,headers=headers)
    try:r=op.open(req,timeout=12)
    except urllib.error.HTTPError as e:r=e
    with r:
        need(r.status==expect,"HTTP_STATUS_MISMATCH");raw=r.read(4194305);need(len(raw)<=4194304,"HTTP_BODY_LIMIT")
    return json.loads(raw)
@contextlib.contextmanager
def session():
    op=urllib.request.build_opener(urllib.request.ProxyHandler({}),urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()))
    request(op,"/api/missions",expect=401)
    ticket=out(["node",str(SERVER),"--issue-ticket"],timeout=15,cwd=ROOT)
    need(re.fullmatch(r"[A-Za-z0-9_-]{43}",ticket),"TICKET_UNVERIFIED")
    request(op,"/api/login",{"ticket":ticket})
    try:yield op
    finally:
        try:request(op,"/api/logout",{})
        except Exception:pass
def status(clean):
    with session() as op:
        m=request(op,"/api/missions");p=request(op,"/api/projects")
        need(m.get("missions")==[] and m.get("active") is None and m.get("productionWrites") is False,"MISSION_LIST_CHANGED")
        if clean:
            need(m.get("executionReady") is False and p.get("mode")=="clean-start" and p.get("projects")==[] and p.get("autonomy")==[] and p.get("releaseAuthorized") is False and p.get("productionWrites") is False,"CLEAN_START_UNVERIFIED")
            need(request(op,"/api/missions",{},409).get("error")=="NEW_CODEX_ADAPTER_NOT_ENABLED","EXECUTION_GATE_UNVERIFIED")
            need(request(op,"/api/projects/MC-003/command",{"action":"resume","revision":0},409).get("error")=="LEGACY_PROJECT_ARCHIVED","LEGACY_GATE_UNVERIFIED")
        else:
            need([(r.get("requestId"),r.get("state"),r.get("operationActive"),r.get("completedMilestones")) for r in p.get("autonomy",[])]==[("MC-002","blocked",False,0),("MC-003","blocked",True,3)] and (p.get("observer") or {}).get("status")=="HOLD","OLD_PROJECT_STATUS_CHANGED")
def tree_manifest(root):
    # No symlink traversal. Hash every archived regular file; keep symlink metadata.
    result={}
    def walk(p,key):
        s=p.lstat();need(s.st_uid==os.getuid(),"ARCHIVE_OWNER_MISMATCH")
        mode=stat.S_IMODE(s.st_mode)
        if stat.S_ISDIR(s.st_mode):
            result[key]={"type":"dir","mode":mode}
            for c in sorted(p.iterdir()):walk(c,key+"/"+c.name)
        elif stat.S_ISREG(s.st_mode):
            with p.open("rb") as f:digest=hashlib.file_digest(f,"sha256").hexdigest()
            result[key]={"type":"file","mode":mode,"size":s.st_size,"sha256":digest}
        elif stat.S_ISLNK(s.st_mode):result[key]={"type":"symlink","target":os.readlink(p)}
        else:raise Hold("UNEXPECTED_ARCHIVE_FILE_TYPE")
    walk(root,".")
    return result
def stop():
    run(["sudo","-n","systemctl","stop",UNIT],timeout=120,capture_output=True);need(not active() and pid()==0,"STOP_UNVERIFIED")
def start():
    run(["sudo","-n","systemctl","start",UNIT],timeout=120,capture_output=True);need(active(),"START_UNVERIFIED")
def health(clean):
    end=time.monotonic()+40
    while time.monotonic()<end:
        try:status(clean);return
        except Exception:time.sleep(2)
    raise Hold("RUNTIME_HEALTH_UNVERIFIED")
def empty_new_store():
    p=STATE/"sho-mc-dynamic-v1"
    if not p.exists():return True
    need(p.is_dir() and not p.is_symlink() and p.stat().st_uid==os.getuid(),"NEW_STORE_UNSAFE")
    return {x.name for x in p.iterdir()}=={"missions.json"} and json.loads((p/"missions.json").read_text()).get("missions")==[]
def main():
    os.umask(0o077);os.environ["PATH"]=str(H/".local/node/bin")+":"+os.environ["PATH"]
    need(os.getuid()!=0 and sys.stdin.isatty(),"OWNER_TTY_REQUIRED")
    need(out(["systemctl","show",UNIT,"--property=User","--value"])==pwd.getpwuid(os.getuid()).pw_name,"UNIT_USER_MISMATCH")
    run(["sudo","-n","true"],timeout=10,capture_output=True)
    base_check();old_hold=verify_holds();no_work();status(False)
    with tempfile.TemporaryDirectory(prefix="mc-clean-stage-") as tmp:
        stage=pathlib.Path(tmp)
        for n,h in (("oracle-clean-start-server.mjs",NEW),("oracle-clean-start-server.test.mjs",TEST)):
            run(["curl","-fsS","--max-time","30",BASE+n,"-o",str(stage/n)],timeout=35,capture_output=True);checked(stage/n,h)
        for n in ("dynamic-missions.mjs","code-qa.mjs","dynamic-qa.mjs"):
            regular(ROOT/n);(stage/n).symlink_to(ROOT/n)
        run(["node","--check","oracle-clean-start-server.mjs"],cwd=stage)
        run(["node","--test","oracle-clean-start-server.test.mjs"],cwd=stage,timeout=60)
        paths=selected();print("ARCHIVE_TARGETS="+str(len(paths)),flush=True)
        for p in paths:print("  "+str(p.relative_to(H)))
        print("Archive (not delete). Stop/start only "+UNIT+". All legacy execution is disabled. Close Mission Control pages.",flush=True)
        if input("Type CLEAN to approve: ").strip()!="CLEAN":print("CANCELLED");return
        base_check();need(verify_holds()==old_hold,"STATE_CHANGED");no_work();status(False)
        need(selected()==paths,"ARCHIVE_SET_CHANGED")
        archive=pathlib.Path(tempfile.mkdtemp(prefix="sho-mc-project-archive-",dir=H))
        shutil.copy2(SERVER,archive/"personal-mission-server.original.mjs")
        checked(archive/"personal-mission-server.original.mjs",OLD[SERVER.name])
        print("PRIVATE_ARCHIVE="+str(archive),flush=True)
        moved=[];changed=False;stopped=False
        try:
            stop();stopped=True;no_work(False)
            need(verify_holds()==old_hold and selected()==paths,"STATE_CHANGED_AFTER_STOP")
            manifests={}
            for p in paths:
                rel=str(p.relative_to(H));manifests[rel]=tree_manifest(p)
                dest=archive/"original"/rel;dest.parent.mkdir(parents=True,exist_ok=True)
                os.rename(p,dest);moved.append((p,dest))
                need(tree_manifest(dest)==manifests[rel],"ARCHIVE_VERIFICATION_FAILED")
            atomic(archive/"manifest.json",json.dumps(manifests,sort_keys=True).encode())
            need(not selected(),"LEGACY_STATE_REMAINS")
            changed=True;atomic(SERVER,checked(stage/"oracle-clean-start-server.mjs",NEW))
            start();health(True)
            need(all(p==STATE/"sho-mc-dynamic-v1" for p in selected()) and empty_new_store(),"LEGACY_STATE_RECREATED")
            for p,dest in moved:need(tree_manifest(dest)==manifests[str(p.relative_to(H))],"ARCHIVE_CHANGED")
            sock=pathlib.Path("/run/sho-mc-dynamic-v1/mobile.sock");s=sock.lstat()
            need(stat.S_ISSOCK(s.st_mode) and s.st_uid==os.getuid() and s.st_mode&0o777==0o600,"PRIVATE_SOCKET_UNVERIFIED")
            need(out(["curl","-sS","--max-time","5","--unix-socket",str(sock),"-o","/dev/null","-w","%{http_code}","http://localhost/pwa-api/missions"])=="403","OWNER_GATE_UNVERIFIED")
            print("ARCHIVED_FILES="+str(sum(1 for v in manifests.values() for f in v.values() if f["type"]=="file")))
            print("ACTIVE_PROJECTS=0")
            print("ACTIVE_MISSIONS=0")
            print("LEGACY_EXECUTION=DISABLED")
            print("ORACLE_CLEAN_START=PASS")
        except BaseException as e:
            print("CLEAN_START_HOLD="+(str(e) if isinstance(e,Hold) else type(e).__name__),flush=True)
            try:
                if not stopped and not moved and not changed and active():raise Hold("ORIGINAL_SERVICE_STOP_NOT_CONFIRMED")
                if active() or pid()!=0:stop()
                no_work(False)
                new=STATE/"sho-mc-dynamic-v1"
                if changed and new.exists():
                    need(empty_new_store(),"NEW_STATE_NOT_EMPTY");os.rename(new,archive/"failed-clean-start-empty-store")
                if changed:atomic(SERVER,checked(archive/"personal-mission-server.original.mjs",OLD[SERVER.name]),(archive/"personal-mission-server.original.mjs").stat().st_mode&0o777)
                for p,dest in reversed(moved):
                    need(not os.path.lexists(p),"ROLLBACK_PATH_OCCUPIED");os.rename(dest,p)
                need(verify_holds()==old_hold,"ROLLBACK_STATE_CHANGED")
                base_check();start();health(False);print("ORACLE_CLEAN_START_ROLLBACK=PASS")
            except BaseException:print("ROLLBACK_MANUAL_REVIEW_REQUIRED; retain private archive")
            raise Hold("CLEAN_START_NOT_ACCEPTED")
if __name__=="__main__":
    try:main()
    except Hold as e:print("HOLD="+str(e));sys.exit(1)
    except Exception as e:print("HOLD="+type(e).__name__);sys.exit(1)
