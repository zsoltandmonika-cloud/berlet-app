#!/usr/bin/env python3
"""Update only the deployed read-only Gauge title link; retain clean-start state."""
import importlib.util, pathlib, os, sys, stat, tempfile, time
sys.dont_write_bytecode=True
HERE=pathlib.Path(__file__).resolve().parent
spec=importlib.util.spec_from_file_location("guard",HERE/"oracle-clean-gauge-rollout.py")
g=importlib.util.module_from_spec(spec);spec.loader.exec_module(g)
OLD="96503dc2445ee5080d18fb83f0d2ec3ea16c3f0a"
NEW="e8a70c27c1eaa9c531245d401bef4ebb0ddaec62"
FILE="codex-plan-gauge.mjs"
BASELINE={"personal-mission-server.mjs":"da7ac56ff026c1bf969a2a48a68fc3d94a5582ad","personal-runtime-ui.mjs":"35abe68c8a79d30aa3a79639872c846bad262f53","dynamic-missions.mjs":"e753597851e345aad2b44c4d16e0683373d8a78b","index.html":"4127a5b1f40fcb925f387854a0dc88c95d479049","codex-plan-usage-cache.mjs":"80e2eeae2451b7bc804913b41790bacc78732a38","codex-plan-usage.mjs":"b83b20d3bd3484e0955405abd23bacc6f95d7007"}
def baseline():
    for n,h in BASELINE.items():g.checked(g.ROOT/n,h)
def verify_live(expected):
    g.health()
    with g.session() as op:
        g.need(g.blob(g.call(op,"/codex-plan-gauge.mjs",binary=True))==expected,"GAUGE_ASSET_MISMATCH")
        end=time.monotonic()+75
        while time.monotonic()<end:
            if g.fresh(g.held(op).get("codexUsage") or {}):break
            time.sleep(2)
        else:raise g.Hold("SERVICE_LIVE_USAGE_UNVERIFIED")
    sock=pathlib.Path("/run/sho-mc-dynamic-v1/mobile.sock")
    s=sock.lstat()
    g.need(stat.S_ISSOCK(s.st_mode) and s.st_uid==os.getuid() and s.st_mode&0o777==0o600,"PRIVATE_SOCKET_UNVERIFIED")
    g.need(g.out(["curl","-sS","--max-time","5","--unix-socket",str(sock),"-o","/dev/null","-w","%{http_code}","http://localhost/pwa-api/missions"])=="403","OWNER_GATE_UNVERIFIED")
def main():
    os.umask(0o077);os.environ["PATH"]=str(g.HOME/".local/node/bin")+":"+os.environ["PATH"]
    g.need(os.getuid()!=0 and sys.stdin.isatty(),"OWNER_TTY_REQUIRED")
    s=g.ROOT.lstat();g.need(stat.S_ISDIR(s.st_mode) and s.st_uid==os.getuid() and not s.st_mode&0o022,"RUNTIME_DIRECTORY_UNSAFE")
    p=g.ROOT/FILE
    baseline();before=g.checked(p,OLD);mode=p.stat().st_mode&0o777
    after=g.checked(HERE/FILE,NEW)
    g.run(["node","--check",str(HERE/FILE)])
    protected=g.state_snapshot();g.no_running_work()
    with g.session() as op:g.held(op)
    g.need(g.out(["systemctl","show",g.UNIT,"--property=User","--value"])==g.pwd.getpwuid(os.getuid()).pw_name,"UNIT_USER_MISMATCH")
    g.need(g.subprocess.run(["sudo","-n","true"],capture_output=True,timeout=10).returncode==0,"SUDO_NONINTERACTIVE_REQUIRED")
    print("Close Mission Control pages. Only the Gauge JS changes; one runtime restart. No inference or project writes.")
    if input("Type LINK to deploy: ").strip()!="LINK":
        print("CANCELLED_NO_DEPLOY");return
    baseline();g.checked(p,OLD);g.no_running_work()
    g.need(g.state_snapshot()==protected,"PROTECTED_STATE_CHANGED")
    backup=pathlib.Path(tempfile.mkdtemp(prefix="sho-mc-gauge-link-rollback-",dir=g.HOME))
    g.atomic(backup/FILE,before,mode);g.checked(backup/FILE,OLD)
    print("LOCAL_ROLLBACK="+str(backup),flush=True)
    stopped=False
    try:
        g.stop();stopped=True
        g.need(g.state_snapshot()==protected,"PROTECTED_STATE_CHANGED_AFTER_STOP")
        baseline();g.checked(p,OLD)
        g.atomic(p,after,mode)
        g.start();verify_live(NEW)
        baseline();g.checked(p,NEW)
        g.need(g.state_snapshot()==protected,"PROTECTED_STATE_CHANGED")
        print("EXECUTION_ENABLED=false\nCLEAN_START_STATE_UNCHANGED=PASS\nORACLE_GAUGE_LINK_DEPLOY=PASS")
    except BaseException as e:
        print("LINK_DEPLOY_HOLD="+(str(e) if isinstance(e,g.Hold) else type(e).__name__))
        if not stopped and g.active() and g.blob(p.read_bytes())==OLD:
            print("ORIGINAL_SERVICE_UNCHANGED")
        else:
            try:
                g.need(g.state_snapshot()==protected,"ROLLBACK_STATE_CHANGED")
                if g.active() or g.pid()!=0:g.stop()
                g.need(g.state_snapshot()==protected,"ROLLBACK_STATE_CHANGED")
                g.need(g.blob(p.read_bytes()) in (OLD,NEW),"ROLLBACK_FILE_CHANGED")
                g.atomic(p,g.checked(backup/FILE,OLD),mode)
                g.start();verify_live(OLD)
                g.need(g.state_snapshot()==protected,"ROLLBACK_STATE_CHANGED")
                print("ORACLE_GAUGE_LINK_ROLLBACK=PASS")
            except BaseException:print("ORACLE_GAUGE_LINK_ROLLBACK=MANUAL_REVIEW_REQUIRED")
        raise g.Hold("DEPLOYMENT_NOT_ACCEPTED")
if __name__=="__main__":
    try:main()
    except Exception as e:
        print("HOLD="+(str(e) if isinstance(e,g.Hold) else type(e).__name__));sys.exit(1)
