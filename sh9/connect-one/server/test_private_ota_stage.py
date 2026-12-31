import hashlib
import json
import os
from pathlib import Path
import tempfile
import unittest
from private_ota_stage import stage,APP,SIGNER
class StagingTest(unittest.TestCase):
    def test_owner_only_atomic_stage_and_fail_closed(self):
        with tempfile.TemporaryDirectory() as d:
            root=Path(d);apk=root/'fixture.apk';grants=root/'grants.json';raw=b'a'*12000
            apk.write_bytes(raw);apk.chmod(0o600)
            grants.write_text(json.dumps([{'ownerId':'11111111-1111-4111-8111-111111111111','profile':'z'}]));grants.chmod(0o600)
            sha=hashlib.sha256(raw).hexdigest()
            def verify(args,**kw):
                if args[0]=='apksigner':return 'Verified using v2 scheme (APK Signature Scheme v2): true\nSigner #1 certificate SHA-256 digest: '+SIGNER+'\n'
                return ('<manifest xmlns:android="http://schemas.android.com/apk/res/android" package="'+APP+'" android:versionCode="77" android:versionName="0.15.50"><application android:allowBackup="false"/></manifest>').encode()
            out=root/'ready'
            for bad in ['0'*64]:
                with self.assertRaises(ValueError):stage(apk,grants,bad,'0.15.50',77,out,verify)
                self.assertFalse(out.exists())
            with self.assertRaises(ValueError):stage(apk,grants,sha,'0.15.48',75,out,verify)
            self.assertFalse(out.exists())
            apk.chmod(0o644)
            with self.assertRaises(ValueError):stage(apk,grants,sha,'0.15.50',77,out,verify)
            apk.chmod(0o600)
            with self.assertRaises(ValueError):stage(apk,grants,sha,'0.15.50',77,out,lambda *a,**k:'bad signer')
            self.assertFalse(out.exists())
            stage(apk,grants,sha,'0.15.50',77,out,verify)
            self.assertEqual((out/'HH-One-private.apk').read_bytes(),raw)
            self.assertEqual(json.loads((out/'approved.json').read_text())['sha256'],sha)
            for x in [out,out/'HH-One-private.apk',out/'approved.json']:self.assertEqual(x.stat().st_mode&0o077,0)
            with self.assertRaises(ValueError):stage(apk,grants,sha,'0.15.50',77,out,verify)

    def test_bridge76_bootstrap_is_allowed(self):
        with tempfile.TemporaryDirectory() as d:
            root=Path(d);apk=root/'fixture.apk';grants=root/'grants.json';raw=b'b'*12000
            apk.write_bytes(raw);apk.chmod(0o600)
            grants.write_text(json.dumps([{'ownerId':'11111111-1111-4111-8111-111111111111','profile':'z'}]));grants.chmod(0o600)
            sha=hashlib.sha256(raw).hexdigest()
            def verify(args,**kw):
                if args[0]=='apksigner':return 'Verified using v2 scheme (APK Signature Scheme v2): true\\nSigner #1 certificate SHA-256 digest: '+SIGNER+'\\n'
                return ('<manifest xmlns:android="http://schemas.android.com/apk/res/android" package="'+APP+'" android:versionCode="76" android:versionName="0.15.49"><application android:allowBackup="false"/></manifest>').encode()
            out=root/'bridge76'
            stage(apk,grants,sha,'0.15.49',76,out,verify)
            meta=json.loads((out/'approved.json').read_text())
            self.assertEqual((meta['versionCode'],meta['version'],meta['sha256']),(76,'0.15.49',sha))
            self.assertEqual((out/'HH-One-private.apk').read_bytes(),raw)
if __name__=='__main__':unittest.main()
