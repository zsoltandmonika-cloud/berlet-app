"""Disposable path-classification fixtures; no real service or file mutations."""
import importlib.util, pathlib, tempfile, unittest, os
spec=importlib.util.spec_from_file_location("clean",pathlib.Path(__file__).with_name("oracle-archive-clean-start.py"))
m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)
class Selection(unittest.TestCase):
    def setUp(self):
        self.temp=tempfile.TemporaryDirectory()
        self.old=(m.STATE,m.POLICY)
        m.STATE=pathlib.Path(self.temp.name)
        m.POLICY=m.STATE/"owner-plan-policy.json"
    def tearDown(self):
        m.STATE,m.POLICY=self.old;self.temp.cleanup()
    def directory(self,n,mode=0o700):
        p=m.STATE/n;p.mkdir(mode=mode);p.chmod(mode);return p
    def file(self,n,mode=0o600):
        p=m.STATE/n;p.write_text("fixture");p.chmod(mode);return p
    def test_exact_observed_markers_and_project_state(self):
        expected={"sho-mc-project-continuations","sho-mc-m1-preflight.AElPOJ","sho-mc-independent-acceptance","sho-mc-dynamic-v1"}
        for n in expected:self.directory(n)
        for n in m.LEGACY_LOCKS:self.file(n)
        self.file("owner-plan-policy.json")
        for n in ("sho-mc-backups","sho-mc-code-v1","sho-mc-worker-v1","sho-connect-one"):self.directory(n)
        self.assertEqual({p.name for p in m.selected()},expected|m.LEGACY_LOCKS|{"owner-plan-policy.json"})
    def test_unknown_project_file_denied(self):
        self.file("sho-mc-project-unrecognized")
        with self.assertRaises(m.Hold):m.selected()
    def test_public_marker_denied(self):
        self.file("sho-mc-qa-v2-upgrade.lock",0o644)
        with self.assertRaises(m.Hold):m.selected()
    def test_symlink_denied(self):
        p=self.file("other")
        (m.STATE/"sho-mc-project-execution-deploy.lock").symlink_to(p)
        with self.assertRaises(m.Hold):m.selected()
    def test_marker_directory_denied(self):
        self.directory("sho-mc-project-execution-deploy.lock")
        with self.assertRaises(m.Hold):m.selected()
    def test_scoped_readonly_proc_probe(self):
        from unittest.mock import patch
        from subprocess import CompletedProcess
        with patch.object(m.subprocess,"run",return_value=CompletedProcess([],0,"PROC_READONLY_PASS\n","")) as call:
            m.check_owner_processes([m.STATE],123)
            args,kw=call.call_args
            self.assertEqual(args[0][:5],["sudo","-n","/usr/bin/python3","-I","-c"])
            import json
            self.assertEqual(json.loads(kw["input"]),{"uid":os.getuid(),"main":123,"roots":[str(m.STATE)]})
        compile(m.PROC_CHECK,"<read-only-proc>","exec")
    def test_proc_probe_fails_closed(self):
        from unittest.mock import patch
        from subprocess import CompletedProcess
        for rc,stdout in [(1,"OWNER_PROCESS_INSPECTION_DENIED"),(1,"ARCHIVE_PATH_IN_USE"),(1,""),(0,"unexpected"),(1,"PROC_READONLY_PASS")]:
            with patch.object(m.subprocess,"run",return_value=CompletedProcess([],rc,stdout,"")):
                with self.assertRaises(m.Hold):m.check_owner_processes([m.STATE],123)
if __name__=="__main__":unittest.main()
