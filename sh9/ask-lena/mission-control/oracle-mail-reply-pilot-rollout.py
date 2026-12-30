#!/usr/bin/env python3
"""Owner-local, one-shot pilot admission. No inference during rollout."""
import importlib.util, pathlib, os, sys, stat, tempfile, time, json
sys.dont_write_bytecode=True
HERE=pathlib.Path(__file__).resolve().parent
spec=importlib.util.spec_from_file_location("guard",HERE/"oracle-clean-gauge-rollout.py")
g=importlib.util.module_from_spec(spec);spec.loader.exec_module(g)
REF="4d23ad3063de794e9a5891b97d23cdc02fb4a1a5"
BASE="https://raw.githubusercontent.com/zsoltandmonika-cloud/berlet-app/"+REF+"/sh9/ask-lena/mission-control/"
PILOT=g.STATE/"sho-mc-mail-reply-pilot-v1"
OLD={"personal-mission-server.mjs":"da7ac56ff026c1bf969a2a48a68fc3d94a5582ad","personal-runtime-ui.mjs":"35abe68c8a79d30aa3a79639872c846bad262f53"}
KEEP={"codex-plan-gauge.mjs":"e8a70c27c1eaa9c531245d401bef4ebb0ddaec62","dynamic-missions.mjs":"e753597851e345aad2b44c4d16e0683373d8a78b","index.html":"4127a5b1f40fcb925f387854a0dc88c95d479049","codex-plan-usage-cache.mjs":"80e2eeae2451b7bc804913b41790bacc78732a38","codex-plan-usage.mjs":"b83b20d3bd3484e0955405abd23bacc6f95d7007","dynamic-qa.mjs":"bdb64c3207a2d8d9c63c9c9da85fa396557b487b","dynamic-qa-harness.mjs":"4d40a5283d1d039e19544d3a46c2e4bc4aa71757"}
DOWNLOAD={"mail-reply-pilot-contract.mjs":"88defdafc0ce313220ad70cb6e9dfc7ab8397694","oracle-mail-reply-pilot-server.mjs":"058ceecd0ae34e43e8aa3a920358404359e8023a","oracle-engine-pilot-ui.mjs":"091e40020c617a5953138e165b093f22dbb0f9b9","codex-mail-reply-pilot.mjs":"d6f264b6f69745661193d91e122bf7113b31e303","codex-mail-reply-pilot-provider.mjs":"0af9519a22f4554becdbb1997b243dc0a5bdcca1","oracle-live-codex-smoke.mjs":"c4a5149e0179ee8b761dbd1b9cff89162efee664","oracle-independent-qa-preflight.mjs":"b59b7269df119b785823324f4035eb66e915fc87","codex-plan-source-adapter.mjs":"f8e20d2676f2a8bb34dc539fee58db9e9af2d2a6","oracle-mail-reply-pilot-server.test.mjs":"6e892c0d6fe9cf66c6f043879ddb0e3b1c72fcc8","codex-mail-reply-pilot.test.mjs":"6a423b922fcb2f9365d338a2487e61881c080ff5"}
REPLACE={"personal-mission-server.mjs":"oracle-mail-reply-pilot-server.mjs","personal-runtime-ui.mjs":"oracle-engine-pilot-ui.mjs"}
ADD={n:h for n,h in DOWNLOAD.items() if not n.endswith(".test.mjs") and n not in REPLACE.values()}
def baseline():
    for n,h in {**OLD,**KEEP}.items():g.checked(g.ROOT/n,h)
    g.need(not os.path.lexists(PILOT),"PILOT_ALREADY_EXISTS_REVIEW")
    g.need(not os.path.lexists(g.STATE/"sho-mc-engine-pilot-v1"),"PREVIOUS_PILOT_EXISTS_REVIEW")
    for n,h in ADD.items():
        if os.path.lexists(g.ROOT/n):g.checked(g.ROOT/n,h)
def verify_new(m,ready):
    end=time.monotonic()+80
    while time.monotonic()<end:
        try:
            with g.session() as op:
                d=g.call(op,"/api/missions");p=g.call(op,"/api/projects")
                g.need(d.get("mode")=="personal-self-hosted" and d.get("productionWrites") is False and d.get("executionReady") is False and d.get("pilotMode") is True and d.get("pilotReady") is ready and d.get("active") is None,"PILOT_MODE_UNVERIFIED")
                rows=d.get("missions")
                g.need(isinstance(rows,list) and len(rows)==1 and rows[0].get("id")==m["id"] and rows[0].get("digest")==m["digest"] and rows[0].get("status")=="queued" and rows[0].get("completed")==0,"PILOT_MISSION_UNVERIFIED")
                g.need(p.get("mode")=="clean-start" and p.get("projects")==[] and p.get("autonomy")==[] and p.get("releaseAuthorized") is False,"LEGACY_MODE_CHANGED")
                g.need(g.blob(g.call(op,"/personal-runtime-ui.mjs",binary=True))==DOWNLOAD["oracle-engine-pilot-ui.mjs"],"PILOT_UI_MISMATCH")
                g.need(g.blob(g.call(op,"/codex-plan-gauge.mjs",binary=True))==KEEP["codex-plan-gauge.mjs"],"GAUGE_CHANGED")
                g.need(g.fresh(d.get("codexUsage") or {}),"LIVE_USAGE_UNVERIFIED")
            break
        except Exception:time.sleep(2)
    else:raise g.Hold("PILOT_RUNTIME_UNVERIFIED")
    sock=pathlib.Path("/run/sho-mc-dynamic-v1/mobile.sock");s=sock.lstat()
    g.need(stat.S_ISSOCK(s.st_mode) and s.st_uid==os.getuid() and s.st_mode&0o777==0o600,"PRIVATE_SOCKET_UNVERIFIED")
    g.need(g.out(["curl","-sS","--max-time","5","--unix-socket",str(sock),"-o","/dev/null","-w","%{http_code}","http://localhost/pwa-api/missions"])=="403","OWNER_GATE_UNVERIFIED")
def main():
    os.umask(0o077);os.environ["PATH"]=str(g.HOME/".local/node/bin")+":"+os.environ["PATH"]
    g.need(os.getuid()!=0 and sys.stdin.isatty(),"OWNER_TTY_REQUIRED")
    s=g.ROOT.lstat();g.need(stat.S_ISDIR(s.st_mode) and s.st_uid==os.getuid() and not s.st_mode&0o022,"RUNTIME_DIRECTORY_UNSAFE")
    baseline();protected=g.state_snapshot();g.no_running_work()
    with g.session() as op:g.held(op)
    g.need(g.out(["systemctl","show",g.UNIT,"--property=User","--value"])==g.pwd.getpwuid(os.getuid()).pw_name,"UNIT_USER_MISMATCH")
    g.need(g.subprocess.run(["sudo","-n","true"],capture_output=True,timeout=10).returncode==0,"SUDO_NONINTERACTIVE_REQUIRED")
    # Require the previous actual smoke result, without displaying owner identity or source.
    smoke=g.STATE/"sho-mc-live-smoke-v1/attempt.json";g.need(g.regular(smoke,True).st_size<=100000,"SMOKE_RECEIPT_UNSAFE")
    prior=json.loads(smoke.read_text())
    g.need(prior.get("status")=="LIVE_CODEX_SMOKE_PASS" and prior.get("inferenceDispatched") is True and prior.get("independentQa",{}).get("qa")=="PASS","SMOKE_NOT_VERIFIED")
    with tempfile.TemporaryDirectory(prefix=".sho-engine-rollout-",dir=g.HOME) as tmp:
        stage=pathlib.Path(tmp)
        for n,h in DOWNLOAD.items():
            g.run(["curl","-fsS","--max-time","30",BASE+n,"-o",str(stage/n)],timeout=35,capture_output=True);g.checked(stage/n,h)
        for n,h in KEEP.items():g.checked(g.ROOT/n,h);(stage/n).symlink_to(g.ROOT/n)
        for n in ("code-qa.mjs","code-task-catalog.mjs","i18n.mjs"):
            g.regular(g.ROOT/n);(stage/n).symlink_to(g.ROOT/n)
        for n in DOWNLOAD:
            if not n.endswith(".test.mjs"):g.run(["node","--check",n],cwd=stage)
        g.run(["node","--test","codex-mail-reply-pilot.test.mjs","oracle-mail-reply-pilot-server.test.mjs"],cwd=stage,timeout=60)
        js='import {referenceSource,replyTask,replySourceAllowed} from "./mail-reply-pilot-contract.mjs";import {checkDynamic} from "./dynamic-qa.mjs";if(!replySourceAllowed(referenceSource))throw Error("CONTRACT_SOURCE_REJECTED");const e=await checkDynamic(referenceSource,replyTask);if(e.qa!=="PASS"||e.cases!==replyTask.cases.length)throw Error("CONTRACT_QA_FAILED");let negative=false;try{await checkDynamic(referenceSource.replace("6000","6001"),replyTask)}catch(e){if(e.message==="INDEPENDENT_QA_FAILED")negative=true;else throw e}if(!negative)throw Error("CONTRACT_NEGATIVE_CONTROL_FAILED");console.log("M1_REFERENCE_QA=PASS CASES="+e.cases);'
        g.run(["node","--input-type=module","-e",js],cwd=stage,timeout=60)
        print("PILOT_OFFLINE_QA=PASS")
        print("Close Mission Control. One service restart. Prepare Smart Email Answer / MC-COAI-007 M1: reviewed request contract using synthetic email fixtures.")
        print("No model turn during setup. In the UI, explicit Start permits one turn only. No real mailbox access, repository write, paid fallback, paid reset or retry.")
        print("Confirm you checked the prior credit history (no recorded usage), zero credits and automatic reload OFF.")
        if input("Type REPLY to approve M1 setup and attest these billing checks: ").strip()!="REPLY":
            print("CANCELLED_NO_DEPLOY");return
        baseline();g.no_running_work()
        with g.session() as op:g.held(op)
        g.need(g.state_snapshot()==protected,"PROTECTED_STATE_CHANGED")
        backup=pathlib.Path(tempfile.mkdtemp(prefix="sho-mc-mail-reply-pilot-rollback-",dir=g.HOME))
        for n,h in OLD.items():g.shutil.copy2(g.ROOT/n,backup/n);g.checked(backup/n,h)
        new_files=[n for n in ADD if not os.path.lexists(g.ROOT/n)]
        print("LOCAL_ROLLBACK="+str(backup),flush=True)
        stopped=False;armed=False;created=False
        try:
            g.stop();stopped=True;baseline()
            g.need(g.state_snapshot()==protected,"PROTECTED_STATE_CHANGED")
            PILOT.mkdir(mode=0o700);created=True;(PILOT/"grant").mkdir(mode=0o700)
            js='import {createPilotWorker,pilotDraft} from "./codex-mail-reply-pilot.mjs";import {join} from "node:path";const p=process.argv[1];const w=createPilotWorker({directory:join(p,"missions"),grantDirectory:join(p,"grant"),execute:async()=>{throw Error("SETUP_NO_INFERENCE")}});const m=w.create(pilotDraft());console.log(JSON.stringify({id:m.id,digest:m.digest}));await w.close();'
            m=json.loads(g.out(["node","--input-type=module","-e",js,str(PILOT)],cwd=stage,timeout=15))
            g.need(g.re.fullmatch(r"m-[a-f0-9-]{36}",m["id"]) and g.re.fullmatch(r"[a-f0-9]{64}",m["digest"]),"PILOT_ID_INVALID")
            for n in new_files:g.atomic(g.ROOT/n,g.checked(stage/n,ADD[n]))
            for dst,src in REPLACE.items():g.atomic(g.ROOT/dst,g.checked(stage/src,DOWNLOAD[src]))
            for n,h in ADD.items():g.checked(g.ROOT/n,h)
            for dst,src in REPLACE.items():g.checked(g.ROOT/dst,DOWNLOAD[src])
            g.start();verify_new(m,False)
            g.need(g.state_snapshot()==protected,"PROTECTED_STATE_CHANGED")
            for n,h in KEEP.items():g.checked(g.ROOT/n,h)
            # Last operation: publish a short-lived, mission-bound, owner-attested grant.
            # Once published, never auto-rollback or retry, since a UI may start immediately.
            t=int(time.time()*1000)
            grant={"version":1,"missionId":m["id"],"digest":m["digest"],"maxTurns":1,"extraBudgetHuf":0,"ownerAttestedAutomaticReloadOff":True,"ownerAttestedSmokeBillingChecked":True,"ownerAttestedNoExtraCharge":True,"issuedAt":t,"expiresAt":t+15*60000}
            armed=True
            g.atomic(PILOT/"grant/grant.json",(json.dumps(grant)+"\n").encode())
            verify_new(m,True)
            print("PILOT_MISSION="+m["id"])
            print("PILOT_READY=PASS (one turn, 15-minute owner grant)")
            print("GENERAL_EXECUTION_ENABLED=false\nSETUP_INFERENCE_DISPATCHED=false\nCLEAN_START_STATE_UNCHANGED=PASS\nORACLE_MAIL_REPLY_PILOT_DEPLOY=PASS")
        except BaseException as e:
            print("PILOT_DEPLOY_HOLD="+(str(e) if isinstance(e,g.Hold) else type(e).__name__))
            if armed:print("PILOT_GRANT_PUBLISH_ATTEMPTED_REVIEW_REQUIRED_NO_RETRY")
            elif not stopped and g.active():print("ORIGINAL_SERVICE_UNCHANGED")
            else:
                try:
                    g.need(g.state_snapshot()==protected,"ROLLBACK_STATE_CHANGED")
                    if g.active() or g.pid()!=0:g.stop()
                    g.need(g.state_snapshot()==protected,"ROLLBACK_STATE_CHANGED")
                    for n,h in OLD.items():g.atomic(g.ROOT/n,g.checked(backup/n,h),(backup/n).stat().st_mode&0o777)
                    for n in new_files:
                        if os.path.lexists(g.ROOT/n):g.checked(g.ROOT/n,ADD[n]);(g.ROOT/n).unlink()
                    if created and PILOT.exists():os.rename(PILOT,backup/"unarmed-pilot-state")
                    baseline();g.start();g.health()
                    print("ORACLE_MAIL_REPLY_PILOT_ROLLBACK=PASS")
                except BaseException:print("ORACLE_MAIL_REPLY_PILOT_ROLLBACK=MANUAL_REVIEW_REQUIRED")
            raise g.Hold("DEPLOYMENT_NOT_ACCEPTED")
if __name__=="__main__":
    try:main()
    except Exception as e:
        print("HOLD="+(str(e) if isinstance(e,g.Hold) else type(e).__name__));sys.exit(1)
