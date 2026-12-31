import copy
import unittest
from unittest.mock import patch
from budy_manifest import A, ET, FCM, PACKAGE, SIGNER, compare, read_apk, resolve_references


class ManifestTests(unittest.TestCase):
    def setUp(self):
        self.base = ET.fromstring(f'''<manifest package="{PACKAGE}" xmlns:android="{A[1:-1]}"
            android:versionCode="75" android:versionName="0.15.48">
            <uses-permission android:name="android.permission.POST_NOTIFICATIONS"/>
            <application android:allowBackup="false">
              <activity android:name="Main" android:exported="true">
                <intent-filter><action android:name="android.intent.action.MAIN"/></intent-filter>
              </activity>
            </application></manifest>''')
        self.new = copy.deepcopy(self.base)
        self.new.set(A+"versionCode", "76")
        self.new.set(A+"versionName", "0.15.49")
        app = self.new.find("application")
        for item in ET.parse("app/src/budyFirebase/AndroidManifest.xml").find("application"):
            if item.get(A+"name").startswith("."):
                item.set(A+"name", PACKAGE+item.get(A+"name"))
            app.append(item)
        self.receiver = ET.SubElement(app, "receiver", {A+"name": FCM, A+"exported": "true",
                                      A+"permission": "com.google.android.c2dm.permission.SEND"})
        ET.SubElement(ET.SubElement(self.receiver, "intent-filter"), "action",
                      {A+"name": "com.google.android.c2dm.intent.RECEIVE"})

    def test_resource_relink(self):
        for root, ref in [(self.base, "0x7f010001"), (self.new, "0x7f020002")]:
            root.find("application/activity").set(A+"resource", "@ref/"+ref)
            resolve_references(root, "  resource "+ref+" xml/widget_info")
        compare(self.base, self.new, True)
        self.new.find("application/activity").set(A+"resource", "@xml/other")
        with self.assertRaises(ValueError):
            compare(self.base, self.new, True)

    def test_allowed(self):
        ET.SubElement(self.new, "uses-permission", {A+"name": "android.permission.WAKE_LOCK"})
        compare(self.base, self.new, True)

    def test_reject_changes(self):
        for path, key, value in [
            (".", "versionCode", "75"), (".", "versionName", "0.15.48"),
            ("application", "debuggable", "true"), ("application", "allowBackup", "true"),
            ("application/service", "exported", "true"), ("application/meta-data", "value", "true"),
            ("application/receiver", "permission", ""), ("application/activity", "exported", "false"),
            ("application/activity/intent-filter/action", "name", "android.intent.action.VIEW"),
            ("uses-permission", "name", "android.permission.READ_SMS")]:
            with self.subTest(path=path, key=key):
                bad = copy.deepcopy(self.new)
                bad.find(path).set(A+key, value)
                with self.assertRaises(ValueError):
                    compare(self.base, bad, True)

    def test_chooser(self):
        alias = ET.SubElement(self.new.find("application"), "activity-alias",
                              {A+"name": "Other", A+"exported": "false"})
        ET.SubElement(alias, "intent-filter")
        with self.assertRaises(ValueError):
            compare(self.base, self.new)

    @patch("budy_manifest.subprocess.check_output")
    def test_certificate(self, command):
        valid = "Signer #1 certificate SHA-256 digest: "+SIGNER
        for output in ["", valid+"0", valid+"\n"+valid.replace("#1", "#2")]:
            command.return_value = output
            with self.assertRaises(ValueError):
                read_apk("fixture.apk", True)
        command.side_effect = [valid, b"<manifest/>", "resource 0x7f010001 xml/widget_info"]
        self.assertEqual(read_apk("fixture.apk", True).tag, "manifest")


if __name__ == "__main__":
    unittest.main()
