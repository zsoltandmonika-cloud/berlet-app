"""Offline fixture checks; no service or owner files touched."""
import importlib.util, pathlib, tempfile, unittest, os, json
spec=importlib.util.spec_from_file_location("rollout",pathlib.Path(__file__).with_name("oracle-clean-gauge-rollout.py"))
m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)
class CleanStart(unittest.TestCase):
    def setUp(self):
        self.temp=tempfile.TemporaryDirectory()
        self.old=m.HOME,m.STATE
        m.HOME=pathlib.Path(self.temp.name);m.STATE=m.HOME/"state";m.STATE.mkdir()
        self.store=m.STATE/"sho-mc-dynamic-v1";self.store.mkdir(mode=0o700)
        self.file=self.store/"missions.json";self.file.write_text('{"version":1,"missions":[]}');self.file.chmod(0o600)
    def tearDown(self):
        m.HOME,m.STATE=self.old;self.temp.cleanup()
    def test_empty(self):
        self.assertEqual(len(m.state_snapshot()),1)
    def test_legacy_reappeared(self):
        (m.STATE/"sho-mc-provider-circuit").mkdir()
        with self.assertRaises(m.Hold):m.state_snapshot()
    def test_old_policy(self):
        p=m.HOME/".config/sho-mc-independent-sources/owner-plan-policy.json";p.parent.mkdir(parents=True);p.write_text("{}")
        with self.assertRaises(m.Hold):m.state_snapshot()
    def test_nonempty_mission(self):
        self.file.write_text('{"version":1,"missions":[{}]}')
        with self.assertRaises(m.Hold):m.state_snapshot()
    def test_unexpected_artifact(self):
        (self.store/"artifact").mkdir()
        with self.assertRaises(m.Hold):m.state_snapshot()
    def test_unsafe_permissions(self):
        self.file.chmod(0o644)
        with self.assertRaises(m.Hold):m.state_snapshot()
    def test_artifact_mapping(self):
        for name,h in m.NEW.items():self.assertEqual(m.FILES[m.SOURCE_NAMES.get(name,name)],h)
        self.assertEqual(m.OLD["personal-mission-server.mjs"],"9df35d6261776c0cade5bf18a26c127e816dd819")
if __name__=="__main__":unittest.main()
