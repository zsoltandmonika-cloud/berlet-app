"""Synthetic fixtures only. No account data, network services or paid calls."""
import functools, http.client, http.server, json, pathlib, subprocess, tempfile, threading, unittest
from unittest.mock import patch
import mirror
def git(repo,*args):
    return subprocess.check_output(["git","-C",str(repo),*args],stderr=subprocess.DEVNULL,text=True).strip()
class MirrorTests(unittest.TestCase):
    def setUp(self):
        self.temp=tempfile.TemporaryDirectory()
        self.base=pathlib.Path(self.temp.name)
        self.root=self.base/"mirror"
        self.root.mkdir()
    def tearDown(self):
        self.temp.cleanup()
    def test_allowed_paths(self):
        for p in ("sh9/index.html","healthhub/assets/icon.svg","sh9/app.js"):
            self.assertTrue(mirror.allowed_path(p),p)
        for p in (".git/config",".env","sh9/../index.html","private/data.json","sh9/qa/report.json","kistesho/mirror.py","sh9/script.sh"):
            self.assertFalse(mirror.allowed_path(p),p)
    def test_http_isolated(self):
        sha="a"*40
        release=self.root/"releases"/sha
        (release/"sh9").mkdir(parents=True)
        (release/"sh9/index.html").write_text("<h1>Synthetic QA</h1>")
        (release/"sh9/.env").write_text("fixture secret")
        (release/"private").mkdir()
        (release/"private/fixture.json").write_text("{}")
        (self.root/"current.json").write_text(json.dumps({"schema":"kistesho.release/1","commit":sha}))
        server=http.server.ThreadingHTTPServer(("127.0.0.1",0),functools.partial(mirror.Mirror,root=self.root))
        worker=threading.Thread(target=server.serve_forever,daemon=True);worker.start()
        def request(method,path,headers=None):
            c=http.client.HTTPConnection("127.0.0.1",server.server_port,timeout=3)
            try:
                c.request(method,path,headers=headers or {})
                r=c.getresponse();return r.status,dict(r.getheaders()),r.read()
            finally:c.close()
        try:
            status,headers,body=request("GET","/berlet-app/sh9/")
            self.assertEqual(status,200);self.assertIn(b"Synthetic QA",body)
            self.assertIn("connect-src 'self'",headers["Content-Security-Policy"])
            self.assertEqual(headers["Cache-Control"],"no-store")
            self.assertEqual(headers["X-Frame-Options"],"DENY")
            self.assertEqual(json.loads(request("GET","/__kistesho/status")[2])["commit"],sha)
            self.assertEqual(request("POST","/berlet-app/sh9/")[0],405)
            self.assertEqual(request("GET","/berlet-app/private/fixture.json")[0],404)
            self.assertEqual(request("GET","/berlet-app/sh9/.env")[0],404)
            self.assertEqual(request("GET","/berlet-app/%2e%2e/current.json")[0],404)
            self.assertEqual(request("GET","/berlet-app/sh9/",{"Host":"not-loopback.example"})[0],421)
        finally:server.shutdown();server.server_close();worker.join(3)
    def test_versioned_sync_and_failed_update(self):
        source=self.base/"source";source.mkdir()
        git(source,"init","-b","main")
        git(source,"config","user.name","Synthetic QA")
        git(source,"config","user.email","qa@example.invalid")
        for p in ("sh9/index.html","healthhub/index.html","sh9/ask-lena/index.html"):
            f=source/p;f.parent.mkdir(parents=True,exist_ok=True);f.write_text(p)
        git(source,"add",".");git(source,"commit","-m","fixture v1")
        checkout=self.base/"checkout"
        subprocess.run(["git","clone",str(source),str(checkout)],check=True,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
        with patch.object(mirror,"REMOTE",{str(source)}):
            first=mirror.sync(checkout,self.root)
            self.assertEqual(first["commit"],git(source,"rev-parse","HEAD"))
            self.assertEqual(mirror.sync(checkout,self.root),first)
            for i in (2,3):
                (source/"sh9/index.html").write_text(str(i))
                git(source,"add",".");git(source,"commit","-m",f"fixture v{i}")
                current=mirror.sync(checkout,self.root)
                self.assertEqual(current["commit"],git(source,"rev-parse","HEAD"))
            self.assertFalse((self.root/"releases"/first["commit"]).exists())
            self.assertEqual(len(list((self.root/"releases").iterdir())),2)
            self.assertEqual((checkout/"sh9/index.html").read_text(),"sh9/index.html")
            (source/"healthhub/index.html").unlink()
            git(source,"add","-A");git(source,"commit","-m","fixture missing entrypoint")
            with self.assertRaisesRegex(RuntimeError,"CLIENT_ENTRYPOINT_MISSING"):
                mirror.sync(checkout,self.root)
            self.assertEqual(mirror.active(self.root)[0]["commit"],current["commit"])
    def test_audit_schema(self):
        data=mirror.audit(self.root)
        self.assertEqual(data["schema"],"kistesho.audit/1")
        self.assertGreater(data["cpu_logical"],0)
        self.assertGreater(data["disk_mib"]["total"],0)
        self.assertIn("MemAvailable",data["memory_mib"])
if __name__=="__main__":unittest.main()
