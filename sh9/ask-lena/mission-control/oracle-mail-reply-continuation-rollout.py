#!/usr/bin/env python3
"""Install only the reviewed #1446 three-step continuation. Preserve M1 bytes."""
import importlib.util, pathlib, os, sys, stat, tempfile, time, json, hashlib
sys.dont_write_bytecode=True
HERE=pathlib.Path(__file__).resolve().parent
spec=importlib.util.spec_from_file_location("guard",HERE/"oracle-clean-gauge-rollout.py")
g=importlib.util.module_from_spec(spec);spec.loader.exec_module(g)
REF="e087aa45626e8d598aa590a3da6b4f1838f76731"
BASE="https://raw.githubusercontent.com/zsoltandmonika-cloud/berlet-app/"+REF+"/sh9/ask-lena/mission-control/"
M1=g.STATE/"sho-mc-mail-reply-pilot-v1";CHAIN=g.STATE/"sho-mc-mail-reply-continuation-v1"
M1_ID="m-4d76a5a4-15bc-40a2-bc8b-0d167fbf8365"
SERVER="personal-mission-server.mjs";OLD="058ceecd0ae34e43e8aa3a920358404359e8023a"
KEEP={"personal-runtime-ui.mjs":"091e40020c617a5953138e165b093f22dbb0f9b9","codex-plan-gauge.mjs":"e8a70c27c1eaa9c531245d401bef4ebb0ddaec62","dynamic-missions.mjs":"e753597851e345aad2b44c4d16e0683373d8a78b","index.html":"4127a5b1f40fcb925f387854a0dc88c95d479049","codex-plan-usage-cache.mjs":"80e2eeae2451b7bc804913b41790bacc78732a38","codex-plan-usage.mjs":"b83b20d3bd3484e0955405abd23bacc6f95d7007","dynamic-qa.mjs":"bdb64c3207a2d8d9c63c9c9da85fa396557b487b","dynamic-qa-harness.mjs":"4d40a5283d1d039e19544d3a46c2e4bc4aa71757","mail-reply-pilot-contract.mjs":"88defdafc0ce313220ad70cb6e9dfc7ab8397694","codex-mail-reply-pilot.mjs":"d6f264b6f69745661193d91e122bf7113b31e303","codex-mail-reply-pilot-provider.mjs":"0af9519a22f4554becdbb1997b243dc0a5bdcca1","oracle-live-codex-smoke.mjs":"c4a5149e0179ee8b761dbd1b9cff89162efee664","oracle-independent-qa-preflight.mjs":"b59b7269df119b785823324f4035eb66e915fc87","codex-plan-source-adapter.mjs":"f8e20d2676f2a8bb34dc539fee58db9e9af2d2a6"}
NEW_SERVER="oracle-mail-reply-continuation-server.mjs"
DOWNLOAD={"mail-reply-continuation-contract.mjs":"d0a222d2c1f9965454979000bfe92d5d4d3ad1a5","codex-mail-reply-continuation.mjs":"7e857ebeb37e5ec7ebaad2bffab6043126d4e23b","codex-mail-reply-continuation-provider.mjs":"dae1ff39be63486077066dd8f077f2fb12b50dd2",NEW_SERVER:"cf7c1c2f308c3f538e1971f474fe47a0c9065bb8","codex-mail-reply-continuation.test.mjs":"b0066678d1c316b469c4ad071184a96df8cac8e4"}
ADD={n:h for n,h in DOWNLOAD.items() if not n.endswith(".test.mjs") and n!=NEW_SERVER}
def snapshot():
    found={}
    for p in [M1,*M1.rglob("*")]:
        s=p.lstat();g.need(s.st_uid==os.getuid() and not s.st_mode&0o077 and not stat.S_ISLNK(s.st_mode),"M1_UNSAFE")
        if stat.S_ISREG(s.st_mode):
            g.need(s.st_size<=4000000,"M1_FILE_TOO_LARGE")
            found[str(p.relative_to(M1))]=hashlib.sha256(p.read_bytes()).hexdigest()
        else:g.need(stat.S_ISDIR(s.st_mode),"M1_UNSAFE")
    g.need(len(found)==6,"M1_UNEXPECTED_FILE_SET")
    return found
def baseline():
    g.checked(g.ROOT/SERVER,OLD)
    for n,h in KEEP.items():g.checked(g.ROOT/n,h)
    g.need(not os.path.lexists(CHAIN),"CHAIN_ALREADY_EXISTS_REVIEW")
    for n,h in ADD.items():
        if os.path.lexists(g.ROOT/n):g.checked(g.ROOT/n,h)
def old_state(op):
    d=g.call(op,"/api/missions");rows=d.get("missions")
    g.need(d.get("active") is None and d.get("executionReady") is False and d.get("pilotReady") is False and isinstance(rows,list) and len(rows)==1 and rows[0].get("id")==M1_ID and rows[0].get("status")=="completed" and rows[0].get("completed")==1,"M1_NOT_COMPLETED")
    return rows[0]
def verify_new(m,prior,ready):
    end=time.monotonic()+80
    while time.monotonic()<end:
        try:
            with g.session() as op:
                d=g.call(op,"/api/missions");p=g.call(op,"/api/projects");rows=d.get("missions")
                g.need(d.get("mode")=="personal-self-hosted" and d.get("productionWrites") is False and d.get("executionReady") is False and d.get("pilotMode") is True and d.get("pilotReady") is ready and d.get("active") is None,"CHAIN_MODE_UNVERIFIED")
                g.need(isinstance(rows,list) and len(rows)==2,"CHAIN_MISSIONS_UNVERIFIED")
                n,o=rows
                g.need(n.get("id")==m["id"] and n.get("digest")==m["digest"] and n.get("status")=="queued" and n.get("completed")==0 and n.get("total")==3,"CHAIN_MISSION_UNVERIFIED")
                g.need(o.get("id")==M1_ID and o.get("status")=="completed" and o.get("completed")==1 and o.get("receipts",[])[0].get("sourceSha256")==prior["sourceSha256"],"M1_HANDOVER_UNVERIFIED")
                g.need(p.get("mode")=="clean-start" and p.get("projects")==[] and p.get("autonomy")==[] and p.get("releaseAuthorized") is False,"LEGACY_MODE_CHANGED")
                g.need(g.fresh(d.get("codexUsage") or {}),"LIVE_USAGE_UNVERIFIED")
            break
        except Exception:time.sleep(2)
    else:raise g.Hold("CHAIN_RUNTIME_UNVERIFIED")
    sock=pathlib.Path("/run/sho-mc-dynamic-v1/mobile.sock");s=sock.lstat()
    g.need(stat.S_ISSOCK(s.st_mode) and s.st_uid==os.getuid() and s.st_mode&0o777==0o600,"PRIVATE_SOCKET_UNVERIFIED")
    g.need(g.out(["curl","-sS","--max-time","5","--unix-socket",str(sock),"-o","/dev/null","-w","%{http_code}","http://localhost/pwa-api/missions"])=="403","OWNER_GATE_UNVERIFIED")
def main():
    os.umask(0o077);os.environ["PATH"]=str(g.HOME/".local/node/bin")+":"+os.environ["PATH"]
    g.need(os.getuid()!=0 and sys.stdin.isatty(),"OWNER_TTY_REQUIRED")
    s=g.ROOT.lstat();g.need(stat.S_ISDIR(s.st_mode) and s.st_uid==os.getuid() and not s.st_mode&0o022,"RUNTIME_DIRECTORY_UNSAFE")
    baseline();protected=g.state_snapshot();oldbytes=snapshot();g.no_running_work()
    with g.session() as op:old_state(op)
    g.need(g.out(["systemctl","show",g.UNIT,"--property=User","--value"])==g.pwd.getpwuid(os.getuid()).pw_name,"UNIT_USER_MISMATCH")
    g.need(g.subprocess.run(["sudo","-n","true"],capture_output=True,timeout=10).returncode==0,"SUDO_NONINTERACTIVE_REQUIRED")
    with tempfile.TemporaryDirectory(prefix=".sho-reply-chain-",dir=g.HOME) as tmp:
        stage=pathlib.Path(tmp)
        for n,h in DOWNLOAD.items():
            g.run(["curl","-fsS","--max-time","30",BASE+n,"-o",str(stage/n)],timeout=35,capture_output=True);g.checked(stage/n,h)
        for n,h in KEEP.items():g.checked(g.ROOT/n,h);(stage/n).symlink_to(g.ROOT/n)
        for n in ("code-qa.mjs","code-task-catalog.mjs","i18n.mjs"):
            g.regular(g.ROOT/n);(stage/n).symlink_to(g.ROOT/n)
        for n in DOWNLOAD:
            if not n.endswith(".test.mjs"):g.run(["node","--check",n],cwd=stage)
        g.run(["node","--test","codex-mail-reply-continuation.test.mjs"],cwd=stage,timeout=60)
        js='import {references,continuationTasks,sourceAllowed} from "./mail-reply-continuation-contract.mjs";import {checkDynamic} from "./dynamic-qa.mjs";for(let i=0;i<references.length;i++){if(!sourceAllowed(i,references[i]))throw Error("CHAIN_REFERENCE_REJECTED");const e=await checkDynamic(references[i],continuationTasks[i]);if(e.qa!=="PASS"||e.cases!==continuationTasks[i].cases.length)throw Error("CHAIN_REFERENCE_QA_FAILED");console.log("M"+(i+2)+"a_REFERENCE_QA=PASS CASES="+e.cases)}'
        g.run(["node","--input-type=module","-e",js],cwd=stage,timeout=60)
        js='import {inspectM1} from "./codex-mail-reply-continuation.mjs";console.log(JSON.stringify(inspectM1(process.argv[1])));'
        prior=json.loads(g.out(["node","--input-type=module","-e",js,str(M1)],cwd=stage,timeout=15))
        g.need(prior.get("qa")=="PASS" and prior.get("missionId")==M1_ID and prior.get("cases")==10,"M1_EVIDENCE_UNVERIFIED")
        g.need(snapshot()==oldbytes,"M1_CHANGED")
        print("M1_HANDOVER_EVIDENCE=PASS")
        print("Close Mission Control. Prepare M2a draft-response contract, M3a insertion contract, M4a review contract. One Start; maximum three source turns; stop on failed QA. Full integration remains pending.")
        print("0 HUF extra budget. No mailbox, repo write, deployment, fallback, paid reset or retry. Verify credit balance remains zero, auto reload OFF, no extra credit usage.")
        if input("Type CHAIN to approve the three-step scope and attest billing checks: ").strip()!="CHAIN":
            print("CANCELLED_NO_DEPLOY");return
        baseline();g.no_running_work()
        with g.session() as op:old_state(op)
        g.need(g.state_snapshot()==protected and snapshot()==oldbytes,"PROTECTED_STATE_CHANGED")
        backup=pathlib.Path(tempfile.mkdtemp(prefix="sho-mc-reply-chain-rollback-",dir=g.HOME))
        g.shutil.copy2(g.ROOT/SERVER,backup/SERVER);g.checked(backup/SERVER,OLD)
        new_files=[n for n in ADD if not os.path.lexists(g.ROOT/n)]
        print("LOCAL_ROLLBACK="+str(backup),flush=True)
        stopped=False;armed=False;created=False
        try:
            g.stop();stopped=True;baseline()
            g.need(g.state_snapshot()==protected and snapshot()==oldbytes,"PROTECTED_STATE_CHANGED")
            CHAIN.mkdir(mode=0o700);created=True;(CHAIN/"grant").mkdir(mode=0o700)
            js='import {createContinuationWorker} from "./codex-mail-reply-continuation.mjs";import {continuationDraft} from "./mail-reply-continuation-contract.mjs";import {join} from "node:path";const [p,m1Root]=process.argv.slice(1);const w=createContinuationWorker({directory:join(p,"missions"),grantDirectory:join(p,"grant"),m1Root,execute:async()=>{throw Error("SETUP_NO_INFERENCE")}});const m=w.create(continuationDraft());console.log(JSON.stringify({id:m.id,digest:m.digest}));await w.close();'
            m=json.loads(g.out(["node","--input-type=module","-e",js,str(CHAIN),str(M1)],cwd=stage,timeout=15))
            g.need(g.re.fullmatch(r"m-[a-f0-9-]{36}",m["id"]) and g.re.fullmatch(r"[a-f0-9]{64}",m["digest"]),"CHAIN_ID_INVALID")
            for n in new_files:g.atomic(g.ROOT/n,g.checked(stage/n,ADD[n]))
            g.atomic(g.ROOT/SERVER,g.checked(stage/NEW_SERVER,DOWNLOAD[NEW_SERVER]))
            for n,h in ADD.items():g.checked(g.ROOT/n,h)
            g.checked(g.ROOT/SERVER,DOWNLOAD[NEW_SERVER])
            g.start();verify_new(m,prior,False)
            g.need(g.state_snapshot()==protected and snapshot()==oldbytes,"PROTECTED_STATE_CHANGED")
            t=int(time.time()*1000)
            grant={"version":1,"missionId":m["id"],"digest":m["digest"],"maxTurns":3,"extraBudgetHuf":0,"predecessorMissionId":M1_ID,"predecessorSourceSha256":prior["sourceSha256"],"ownerAttestedAutomaticReloadOff":True,"ownerAttestedSmokeBillingChecked":True,"ownerAttestedNoExtraCharge":True,"issuedAt":t,"expiresAt":t+15*60000}
            armed=True;g.atomic(CHAIN/"grant/grant.json",(json.dumps(grant)+"\n").encode())
            verify_new(m,prior,True)
            print("CHAIN_MISSION="+m["id"])
            print("CHAIN_READY=PASS (3 steps; 15-minute grant; one Start)")
            print("M1_UNCHANGED=PASS\nGENERAL_EXECUTION_ENABLED=false\nSETUP_INFERENCE_DISPATCHED=false\nORACLE_MAIL_REPLY_CONTINUATION_DEPLOY=PASS")
        except BaseException as e:
            print("CHAIN_DEPLOY_HOLD="+(str(e) if isinstance(e,g.Hold) else type(e).__name__))
            if armed:print("CHAIN_GRANT_PUBLISH_ATTEMPTED_REVIEW_REQUIRED_NO_RETRY")
            elif not stopped and g.active():print("ORIGINAL_SERVICE_UNCHANGED")
            else:
                try:
                    g.need(g.state_snapshot()==protected and snapshot()==oldbytes,"ROLLBACK_STATE_CHANGED")
                    if g.active() or g.pid()!=0:g.stop()
                    g.atomic(g.ROOT/SERVER,g.checked(backup/SERVER,OLD),(backup/SERVER).stat().st_mode&0o777)
                    for n in new_files:
                        if os.path.lexists(g.ROOT/n):g.checked(g.ROOT/n,ADD[n]);(g.ROOT/n).unlink()
                    if created and CHAIN.exists():os.rename(CHAIN,backup/"unarmed-chain-state")
                    baseline();g.start()
                    end=time.monotonic()+45
                    while time.monotonic()<end:
                        try:
                            with g.session() as op:old_state(op)
                            break
                        except Exception:time.sleep(2)
                    else:raise g.Hold("ROLLBACK_HEALTH_UNVERIFIED")
                    print("ORACLE_MAIL_REPLY_CONTINUATION_ROLLBACK=PASS")
                except BaseException:print("ORACLE_MAIL_REPLY_CONTINUATION_ROLLBACK=MANUAL_REVIEW_REQUIRED")
            raise g.Hold("DEPLOYMENT_NOT_ACCEPTED")
if __name__=="__main__":
    try:main()
    except Exception as e:
        print("HOLD="+(str(e) if isinstance(e,g.Hold) else type(e).__name__));sys.exit(1)
