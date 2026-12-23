#!/usr/bin/env bash
# Owner-local launcher. No lock deletion, no automatic inference retries.
set -euo pipefail
umask 077
cd "$HOME/sho-mc-dynamic.jtRHhd"
test "$(id -un)" = ubuntu
DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
NODE="$HOME/.local/node/bin/node"
"$NODE" --test "$DIR/project-dispatcher.test.mjs"
sudo /usr/bin/python3 - <<'PY'
import os,json,time,hashlib,tempfile,subprocess
from pathlib import Path
d=Path("/home/ubuntu/.local/state/sho-mc-project-execution")
lock=d/"MC-003.lock"
s=lock.lstat()
import stat
assert stat.S_ISREG(s.st_mode) and s.st_size==0
for unit in ["run-u1018","sho-mc-wallet-w4-recovery","sho-mc-wallet-w4-recovery-v2","sho-mc-wallet-w4-recovery-v3"]:
    a=subprocess.check_output(["systemctl","show",unit+".service","-p","MainPID","-p","ActiveState"],text=True)
    f=dict(x.split("=",1) for x in a.splitlines())
    assert f["MainPID"]=="0"
    assert f["ActiveState"] in ("inactive","failed")
state=(d/"MC-003-W1-W4-continuation.json").read_bytes()
e=json.loads(state)
assert hashlib.sha256(e["payload"].encode()).hexdigest()==e["sha256"]
x=json.loads(e["payload"])
assert x["status"]=="running" and x["attempt"]==3 and x["operation"]["batchId"]=="W4"
assert [r["batchId"] for r in x["receipts"]]==["W1","W2","W3"]
assert not (d/"MC-003-W4-continuation-M2.json").exists()
assert not (d/"MC-003-W4-interrupted-attempt-3.json").exists()
for p in Path("/proc").iterdir():
    if not p.name.isdigit():
        continue
    try:
        for fd in (p/"fd").iterdir():
            try:
                f=fd.stat()
                assert (f.st_dev,f.st_ino)!=(s.st_dev,s.st_ino),"LOCK_IN_USE"
            except (FileNotFoundError,ProcessLookupError):
                pass
    except (FileNotFoundError,ProcessLookupError):
        pass
proof=dict(version=1,lock=str(lock),dev=str(s.st_dev),ino=str(s.st_ino),
    stateSha256=hashlib.sha256(state).hexdigest(),
    bootId=Path("/proc/sys/kernel/random/boot_id").read_text().strip(),
    holders=0,at=int(time.time()*1000))
fd,p=tempfile.mkstemp(dir="/run")
with os.fdopen(fd,"w") as f:
    json.dump(proof,f)
os.chmod(p,0o644)
os.replace(p,"/run/sho-mc-w4-lock-proof.json")
print("W4_LOCK_PROOF=PASS")
PY
sudo systemd-run \
  --unit=sho-mc-wallet-w4-recovery-v3 \
  -p Type=exec -p User=ubuntu -p Group=ubuntu \
  -p NoNewPrivileges=yes -p ProtectSystem=full -p UMask=0077 \
  -p MemoryMax=512M -p TasksMax=128 \
  -p LoadCredentialEncrypted=sho-siwc-key:/etc/credstore.encrypted/sho-siwc-key \
  --setenv=HOME=/home/ubuntu --setenv=SHO_MC_PROJECT_REPO="$PWD" \
  --setenv=PATH=/home/ubuntu/.local/node/bin:/usr/bin:/bin \
  "$NODE" "$DIR/project-wallet-continuation-cli.mjs" \
  recover-interrupted-w4 --app-credits-disabled --accept-additional-plan-usage
