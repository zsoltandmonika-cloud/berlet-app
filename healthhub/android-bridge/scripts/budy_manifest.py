"""Compare decoded APK manifests. Run with apkanalyzer on a trusted runner."""
import argparse
import collections
import hashlib
import re
import subprocess
import xml.etree.ElementTree as ET
from pathlib import Path

PACKAGE = "hu.zsoltmonika.healthhubbridge"
SIGNER = "1045e5cc520eded12ebdec76eaf946cda0888f8cbccc7a2cdfc62a6aec92eb1e"
A = "{http://schemas.android.com/apk/res/android}"
FCM = "com.google.firebase.iid.FirebaseInstanceIdReceiver"
NORMAL = {"android.permission.WAKE_LOCK", "com.google.android.c2dm.permission.RECEIVE"}
COMPONENTS = {"activity", "activity-alias", "service", "receiver", "provider"}


def require(ok, message):
    if not ok:
        raise ValueError(message)


def canonical(node):
    return node.tag, sorted(node.attrib.items()), sorted(map(canonical, node))


def components(root):
    result = {}
    for item in root.find("application"):
        if item.tag in COMPONENTS:
            name = item.attrib[A+"name"]
            require(name not in result, "duplicate component")
            result[name] = item
    return result


def compare(before, after, signed=False):
    for root, code, version in [(before, "75", "0.15.48"), (after, "76", "0.15.49")]:
        require(root.get("package") == PACKAGE, "wrong application ID")
        app = root.find("application")
        require(app.get(A+"allowBackup") == "false", "backup policy changed")
        if signed:
            require(root.get(A+"versionCode") == code and root.get(A+"versionName") == version,
                    "incorrect signed version")
            require(app.get(A+"debuggable", "false") == "false", "debuggable release")
    for key in ["name", "permission", "taskAffinity", "enabled", "usesCleartextTraffic"]:
        require(before.find("application").get(A+key) == after.find("application").get(A+key),
                "application policy changed")
    old, new = components(before), components(after)
    for name, item in old.items():
        require(name in new, "missing existing component: " + name)
        if canonical(item) != canonical(new[name]):
            for x, y in zip(item.iter(), new[name].iter()):
                for key in x.attrib.keys() | y.attrib.keys():
                    if x.get(key) != y.get(key):
                        raise ValueError(f"{name} {key} changed from {x.get(key)} to {y.get(key)}")
            raise ValueError("component or filter changed: " + name)
    for name in new.keys() - old.keys():
        item = new[name]
        if name == FCM:
            require(item.tag == "receiver" and item.get(A+"exported") == "true" and
                    item.get(A+"permission") == "com.google.android.c2dm.permission.SEND" and
                    [x.get(A+"name") for x in item.findall("intent-filter/action")] ==
                    ["com.google.android.c2dm.intent.RECEIVE"], "unsafe FCM receiver")
        else:
            require(item.get(A+"exported") == "false", "unexpected export: " + name)
        if item.tag in {"activity", "activity-alias"}:
            require(item.find("intent-filter") is None, "additional Android chooser route")
    require(FCM in new, "missing FCM receiver")
    for suffix, kind in [("BudyFirebaseService", "service"), ("BudyFirebasePairingActivity", "activity")]:
        component = new.get(PACKAGE+"."+suffix)
        require(component is not None and component.tag == kind and
                component.get(A+"exported") == "false", "missing private Budy component")
    for setting in ["firebase_messaging_auto_init_enabled", "firebase_analytics_collection_enabled"]:
        values = [x.get(A+"value") for x in after.findall("application/meta-data")
                  if x.get(A+"name") == setting]
        require(values == ["false"], "automatic Firebase initialization or analytics")
    def permissions(root):
        return collections.Counter((x.tag, tuple(sorted(x.attrib.items()))) for x in root
                                   if x.tag.startswith(("uses-permission", "permission")))
    base, candidate = permissions(before), permissions(after)
    require(not (base-candidate), "permission removed or modified")
    for (tag, attrs), count in (candidate-base).items():
        name = dict(attrs).get(A+"name")
        require(tag == "uses-permission" and name in NORMAL and len(attrs) == 1 and count == 1,
                "unexpected permission: " + str(name))
        print("Review added normal permission", name)
    print("New components", sorted(new.keys()-old.keys()))


def resolve_references(root, dump):
    # AAPT assigns IDs independently for each link. Compare the resource names
    # from each actual APK, including widget descriptors and FileProvider paths.
    names = {int(number, 16): name for number, name in re.findall(
        r"(?m)^\s*resource\s+(0x[0-9a-fA-F]+)\s+(\S+/\S+)", dump)}
    require(names, "missing compiled resource table")
    for node in root.iter():
        for key, value in list(node.attrib.items()):
            match = re.fullmatch(r"@(?:ref/)?(0x[0-9a-fA-F]+|[0-9]+)", value)
            if match:
                number = int(match.group(1), 0)
                if number >> 24 == 0x7f:
                    require(number in names, "unknown compiled resource " + value)
                    node.set(key, "@" + names[number])


def read_apk(path, signed):
    if signed:
        output = subprocess.check_output(["apksigner", "verify", "--print-certs", path], text=True)
        require(re.findall(r"^Signer #\d+ certificate SHA-256 digest: (\w+)$", output, re.M)
                == [SIGNER], "unexpected signing identity")
    root = ET.fromstring(subprocess.check_output(["apkanalyzer", "manifest", "print", path]))
    resolve_references(root, subprocess.check_output(["aapt2", "dump", "resources", path], text=True))
    return root


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("baseline", type=Path)
    parser.add_argument("candidate", type=Path)
    parser.add_argument("--debug-comparison", action="store_true")
    args = parser.parse_args()
    signed = not args.debug_comparison
    try:
        compare(read_apk(args.baseline, signed), read_apk(args.candidate, signed), signed)
    except (ValueError, KeyError, ET.ParseError, OSError, subprocess.CalledProcessError) as error:
        print("::error::Budy APK check failed: " + str(error).splitlines()[0])
        raise
    print("Signed 75/76 checks passed" if signed else "Debug manifest comparison passed")
    print("Candidate SHA256", hashlib.sha256(args.candidate.read_bytes()).hexdigest())
