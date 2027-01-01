"""AutoConnect debug-only manifest guard; the legacy signing guard stays strict."""
import copy
import sys
import xml.etree.ElementTree as ET
from budy_manifest import A, PACKAGE, canonical, compare, components, read_apk, require

EXPECTED = ET.fromstring(f'''<intent-filter xmlns:android="{A[1:-1]}">
 <action android:name="android.intent.action.VIEW"/>
 <category android:name="android.intent.category.DEFAULT"/>
 <category android:name="android.intent.category.BROWSABLE"/>
 <data android:scheme="healthhubconnect" android:host="budy-autoconnect"/>
</intent-filter>''')


def compare_autoconnect(before, after):
    name = PACKAGE + ".MainActivity"
    old = components(before).get(name)
    require(old is not None and old.get(A+"exported") == "true", "missing existing launcher")
    require(not any(canonical(x) == canonical(EXPECTED) for x in old.findall("intent-filter")),
            "baseline already contains AutoConnect")
    clean = copy.deepcopy(after)
    new = components(clean).get(name)
    require(new is not None, "missing existing launcher")
    matching = [x for x in new.findall("intent-filter") if canonical(x) == canonical(EXPECTED)]
    require(len(matching) == 1, "exactly one scoped AutoConnect route required")
    new.remove(matching[0])
    # Everything else remains subject to the original strict comparison.
    compare(before, clean, signed=False)


if __name__ == "__main__":
    require(len(sys.argv) == 3, "debug baseline and candidate required")
    compare_autoconnect(read_apk(sys.argv[1], False), read_apk(sys.argv[2], False))
    print("BUDY_AUTOCONNECT_DEBUG_MANIFEST=PASS")
