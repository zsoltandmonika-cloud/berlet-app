"""Synthetic fixtures only. No real service, provider or owner state."""
import importlib.util, json, hashlib, pathlib, tempfile, time, unittest
spec=importlib.util.spec_from_file_location("rollout",pathlib.Path(__file__).with_name("oracle-gauge-guarded-rollout.py"))
m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)
class Checks(unittest.TestCase):
    def setUp(self):
        self.temp=tempfile.TemporaryDirectory()
        self.old=m.STATE;m.STATE=pathlib.Path(self.temp.name)
        a={"requestId":"MC-002","status":"blocked","reason":"PROJECT_ADAPTER_UNCERTAIN","receipts":[],"operation":None}
        b={"requestId":"MC-003","status":"blocked","reason":"CODEX_TIMEOUT_TURN","receipts":[{"phase":x} for x in ["M1","M2","M3"]],"operation":{"phase":"M4"}}
        p={"requestId":"MC-003","state":"HOLD","reason":"CODEX_TIMEOUT_TURN"}
        i={"requestId":"MC-003","phase":"M4","productionWrites":False,"releaseAuthorized":False}
        for path,v in zip(m.PROTECTED,[a,b,p,i,i]):self.record(path,v)
    def tearDown(self):
        m.STATE=self.old;self.temp.cleanup()
    def record(self,rel,v):
        p=m.STATE/rel;p.parent.mkdir(parents=True,exist_ok=True)
        s=json.dumps(v);p.write_text(json.dumps({"payload":s,"sha256":hashlib.sha256(s.encode()).hexdigest()}));p.chmod(0o600)
    def test_exact_hold(self):
        x=m.state_snapshot();self.assertEqual(len(x),6)
        self.assertEqual(x,m.state_snapshot())
    def test_drift_rejected(self):
        self.record(m.PROTECTED[2],{"requestId":"MC-003","state":"READY"})
        with self.assertRaises(m.Hold):m.state_snapshot()
    def test_checkpoint_replay_rejected(self):
        self.record("sho-mc-project-continuations/MC-003-M4-candidate.json",{})
        with self.assertRaises(m.Hold):m.state_snapshot()
    def test_dynamic_mission_rejected(self):
        p=m.STATE/"sho-mc-dynamic-v1/missions.json";p.parent.mkdir();p.write_text('{"version":1,"missions":[{"status":"queued"}]}');p.chmod(0o600)
        with self.assertRaises(m.Hold):m.state_snapshot()
    def test_bad_digest_rejected(self):
        p=m.STATE/m.PROTECTED[0];p.write_text('{"payload":"{}","sha256":"bad"}')
        with self.assertRaises(m.Hold):m.state_snapshot()
    def test_freshness(self):
        t=int(time.time()*1000);x={"source":"codex-app-server","status":"observed","plan":"plus","observedAt":t,"windows":{k:{"kind":k,"windowDurationMins":d,"remainingPercent":96,"resetAtMs":t+300000} for k,d in [("fiveHour",300),("weekly",10080)]}}
        self.assertTrue(m.fresh(x));x["observedAt"]=t-61000;self.assertFalse(m.fresh(x))
        x["observedAt"]=t;x["windows"]["fiveHour"]["resetAtMs"]=t-1;self.assertFalse(m.fresh(x))
    def test_atomic_local_copy(self):
        p=m.STATE/"fixture";m.atomic(p,b"original");self.assertEqual(p.read_bytes(),b"original");self.assertEqual(p.stat().st_mode&0o777,0o600)
        m.atomic(p,b"replacement");self.assertEqual(p.read_bytes(),b"replacement")
if __name__=="__main__":unittest.main()
