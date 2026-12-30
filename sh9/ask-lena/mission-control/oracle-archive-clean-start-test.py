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
if __name__=="__main__":unittest.main()
