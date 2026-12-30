#!/usr/bin/env bash
# Read-only installed-baseline staging and idle snapshot. No deploy, restart, model turn
# or project mutation. Uses one ordinary short-lived owner ticket and logs out.
set -Eeuo pipefail
umask 077
export PATH="$HOME/.local/node/bin:$PATH"
test "$(id -u)" -ne 0
runtime="$HOME/.local/share/sho-mc-dynamic-v1"
test -d "$runtime"
check() { test "$(git hash-object "$1")" = "$2"; }
check "$runtime/personal-mission-server.mjs" 2fea22a58310dd44b8152d1ee079be59bb40f992
check "$runtime/personal-runtime-ui.mjs" e54f06710cc1a23ec845d8de77c90ae33c029f58
check "$runtime/dynamic-missions.mjs" e753597851e345aad2b44c4d16e0683373d8a78b
check "$runtime/index.html" 4127a5b1f40fcb925f387854a0dc88c95d479049
systemctl is-active --quiet sho-mc-dynamic-v1.service
echo INSTALLED_BASELINE=PASS
stage="$(mktemp -d)"
trap 'rm -rf -- "$stage"' EXIT
base="https://raw.githubusercontent.com/zsoltandmonika-cloud/berlet-app/8b3316a0afe553ccf9f37473785c96a220e103bf/sh9/ask-lena/mission-control"
fetch() {
 curl -fsS --max-time 30 "$base/$1" -o "$stage/$1"
 check "$stage/$1" "$2"
}
fetch oracle-gauge-installed-server-candidate.mjs b0cf045618cd706581e92578bcbc6687d7a20ef9
fetch personal-runtime-ui.mjs 5a72540989ae13a83a54019f9cf4fe94987fe09e
fetch codex-plan-gauge.mjs 5c02edead1bc396e44110dbfabc76f6c3fa658e3
fetch codex-plan-usage-cache.mjs 80e2eeae2451b7bc804913b41790bacc78732a38
fetch codex-plan-usage.mjs b83b20d3bd3484e0955405abd23bacc6f95d7007
fetch oracle-gauge-installed-server.test.mjs b00875e63ea8ad0448d0a80b2eaa0699069ada82
fetch personal-mission-server.test.mjs 50d0826d28867703a8b5f0719492422285859ee5
for f in dynamic-missions.mjs codex-source-adapter.mjs code-qa.mjs dynamic-qa.mjs project-control-status.mjs index.html; do
 test -f "$runtime/$f"
 ln -s "$runtime/$f" "$stage/$f"
done
cp "$stage/oracle-gauge-installed-server-candidate.mjs" "$stage/personal-mission-server.mjs"
echo STAGED_INTEGRITY=PASS
(
 cd "$stage"
 for f in oracle-gauge-installed-server-candidate.mjs personal-runtime-ui.mjs codex-plan-gauge.mjs codex-plan-usage-cache.mjs codex-plan-usage.mjs; do node --check "$f"; done
 node --test oracle-gauge-installed-server.test.mjs personal-mission-server.test.mjs
)
echo EXACT_HOST_DEPENDENCY_TEST=PASS
python3 - "$runtime" <<'PY'
import collections, http.cookiejar, json, os, re, subprocess, sys
import urllib.request
root=sys.argv[1]
base="http://127.0.0.1:8792"
jar=http.cookiejar.CookieJar()
opener=urllib.request.build_opener(urllib.request.ProxyHandler({}),urllib.request.HTTPCookieProcessor(jar))
def call(path, payload=None):
    data=None if payload is None else json.dumps(payload).encode()
    headers={"Origin":base}
    if data is not None: headers["Content-Type"]="application/json"
    req=urllib.request.Request(base+path,data=data,headers=headers)
    with opener.open(req,timeout=12) as res:
        raw=res.read(4194305)
        if len(raw)>4194304: raise ValueError("LIMIT")
        return json.loads(raw)
def label(value):
    return value if isinstance(value,str) and re.fullmatch(r"[A-Za-z0-9_-]{1,80}",value) else "unknown"
logged=False
try:
    ticket=subprocess.check_output(["node",root+"/personal-mission-server.mjs","--issue-ticket"],cwd=root,stderr=subprocess.DEVNULL,text=True,timeout=15).strip()
    if not re.fullmatch(r"[A-Za-z0-9_-]{43}",ticket): raise ValueError("TICKET")
    call("/api/login",{"ticket":ticket})
    logged=True
    m=call("/api/missions")
    p=call("/api/projects")
    states=collections.Counter(label(x.get("status")) for x in m["missions"])
    print("MISSION_STATES="+json.dumps(states,sort_keys=True))
    print("MISSION_ACTIVE="+str(bool(m.get("active"))).lower())
    observer=p.get("observer") or {}
    print("PROJECT_OBSERVER="+label(observer.get("mode"))+"/"+label(observer.get("status")))
    integration=p.get("integration") or {}
    print("PROJECT_INTEGRATION="+label(integration.get("mode")))
    rows=p.get("autonomy")
    if not isinstance(rows,list): rows=[]
    safe=[{"id":label(x.get("requestId")),"state":label(x.get("state")),"operationActive":x.get("operationActive") if isinstance(x.get("operationActive"),bool) else None} for x in rows]
    print("PROJECT_STATES="+json.dumps(safe))
    idle=not m.get("active") and not states.get("running") and not states.get("paused") and len(rows)==2 and all(x["state"] in ("not-armed","blocked","release-review") and x["operationActive"] is False for x in safe) and observer.get("status") in ("IDLE","HOLD")
    print("IDLE_SNAPSHOT="+("PASS" if idle else "HOLD"))
except Exception:
    print("IDLE_SNAPSHOT=UNVERIFIED")
    sys.exit(1)
finally:
    if logged:
        try: call("/api/logout",{})
        except Exception: pass
PY
echo PREFLIGHT_ONLY_NO_DEPLOY=PASS
