#!/usr/bin/env python3
"""kisteSHO: owner-local, read-only client mirror. No production API proxy."""
import argparse, datetime, functools, http.server, json, os, pathlib, shutil, subprocess, sys, tarfile, tempfile, urllib.parse
BASE = pathlib.Path.home()/".local/share/kistesho"
REMOTE = {"https://github.com/zsoltandmonika-cloud/berlet-app.git","https://github.com/zsoltandmonika-cloud/berlet-app","git@github.com:zsoltandmonika-cloud/berlet-app.git","ssh://git@github.com/zsoltandmonika-cloud/berlet-app.git"}
MIB=1024**2
def cmd(*args,cwd=None):
    return subprocess.check_output(args,cwd=cwd,stderr=subprocess.DEVNULL,text=True).strip()
def audit(root):
    root.mkdir(mode=0o700,parents=True,exist_ok=True)
    total,used,free=shutil.disk_usage(root)
    mem={}
    for line in pathlib.Path("/proc/meminfo").read_text().splitlines():
        key,val=line.split(":",1)
        if key in ("MemTotal","MemAvailable","SwapTotal","SwapFree"):
            mem[key]=int(val.split()[0])//1024
    return {"schema":"kistesho.audit/1","cpu_logical":os.cpu_count(),"memory_mib":mem,
            "disk_mib":{"total":total//MIB,"used":used//MIB,"free":free//MIB},
            "chromium":bool(shutil.which("chromium") or shutil.which("chromium-browser") or shutil.which("google-chrome")),
            "node":bool(shutil.which("node")),"python":sys.version.split()[0]}
def sync(repo,root):
    import fcntl
    root.mkdir(mode=0o700,parents=True,exist_ok=True)
    with (root/"sync.lock").open("a") as lock:
        fcntl.flock(lock,fcntl.LOCK_EX|fcntl.LOCK_NB)
        if cmd("git","remote","get-url","origin",cwd=repo) not in REMOTE:
            raise RuntimeError("ORIGIN_MISMATCH")
        subprocess.run(["git","fetch","--no-tags","origin","refs/heads/main:refs/remotes/origin/kistesho-main"],cwd=repo,check=True,timeout=180,env={**os.environ,"GIT_TERMINAL_PROMPT":"0"})
        sha=cmd("git","rev-parse","refs/remotes/origin/kistesho-main^{commit}",cwd=repo)
        release=root/"releases"/sha
        if not release.is_dir():
            root.joinpath("releases").mkdir(mode=0o700,exist_ok=True)
            sizes=cmd("git","ls-tree","-rl",sha,cwd=repo)
            raw=sum(int(parts[3]) for line in sizes.splitlines() if len(parts:=line.split(maxsplit=4))>=4 and parts[1]=="blob" and parts[3].isdigit())
            if shutil.disk_usage(root).free < max(1024*MIB,raw*3+512*MIB):
                raise RuntimeError("INSUFFICIENT_DISK_HEADROOM")
            with tempfile.TemporaryDirectory(prefix="stage-",dir=root) as tmp:
                tmp=pathlib.Path(tmp)
                archive=tmp/"release.tar"
                subprocess.run(["git","archive","--format=tar","--output="+str(archive),sha],cwd=repo,check=True)
                stage=tmp/"tree"; stage.mkdir()
                with tarfile.open(archive) as tar:
                    for m in tar.getmembers():
                        if not (m.isfile() or m.isdir()):
                            raise RuntimeError("UNSUPPORTED_ARCHIVE_MEMBER")
                        if not (stage/m.name).resolve().is_relative_to(stage.resolve()):
                            raise RuntimeError("ARCHIVE_PATH_ESCAPE")
                    tar.extractall(stage,filter="data")
                for required in ("sh9/index.html","healthhub/index.html","sh9/ask-lena/index.html"):
                    if not (stage/required).is_file():
                        raise RuntimeError("CLIENT_ENTRYPOINT_MISSING:"+required)
                stage.rename(release)
        pointer=root/"current.json"
        previous_status=json.loads(pointer.read_text()) if pointer.exists() else {}
        previous=previous_status.get("commit")
        if previous==sha:
            return previous_status
        status={"schema":"kistesho.release/1","commit":sha,"previous":previous if previous!=sha else None,"synced_at":datetime.datetime.now(datetime.timezone.utc).isoformat(),"entry":"/berlet-app/sh9/"}
        temp=root/"current.next";temp.write_text(json.dumps(status,indent=2));os.replace(temp,pointer)
        # Only the mirror-owned release tree is retained; never touch the original checkout.
        releases=root/"releases"
        old=[p for p in releases.iterdir() if p.is_dir() and not p.is_symlink() and len(p.name)==40 and all(c in "0123456789abcdef" for c in p.name) and p.name not in (sha,previous)]
        for p in old: shutil.rmtree(p)
        return status
def active(root):
    p=json.loads((root/"current.json").read_text());sha=p["commit"]
    if len(sha)!=40 or any(c not in "0123456789abcdef" for c in sha):
        raise RuntimeError("INVALID_RELEASE")
    return p,root/"releases"/sha
STATIC={".html",".htm",".js",".css",".mjs",".json",".webmanifest",".png",".jpg",".jpeg",".webp",".gif",".svg",".ico",".woff",".woff2",".ttf",".otf",".mp4",".webm",".mp3",".wav",".ogg",".avif",".txt",".wasm"}
DENY={"node_modules","supabase","scripts","tests","test","qa","kistesho","mission-control-server","secrets","credentials","backups","private","functions"}
def allowed_path(path):
    parts=pathlib.PurePosixPath(path).parts
    return bool(parts) and all(not p.startswith(".") and p.lower() not in DENY for p in parts) and pathlib.PurePosixPath(path).suffix.lower() in STATIC
class Mirror(http.server.SimpleHTTPRequestHandler):
    def __init__(self,*args,root,**kwargs):
        self.mirror_root=root
        super().__init__(*args,directory=str(root),**kwargs)
    def end_headers(self):
        self.send_header("Cache-Control","no-store")
        self.send_header("X-Content-Type-Options","nosniff")
        self.send_header("Referrer-Policy","no-referrer")
        self.send_header("Permissions-Policy","camera=(), microphone=(), geolocation=(), payment=(), usb=()")
        self.send_header("X-Frame-Options","DENY")
        self.send_header("Content-Security-Policy","default-src 'self' data: blob:; script-src 'self' 'unsafe-inline' 'unsafe-eval' blob:; style-src 'self' 'unsafe-inline'; connect-src 'self'; img-src 'self' data: blob:; media-src 'self' data: blob:; frame-src 'self'; worker-src 'none'; form-action 'none'; object-src 'none'; base-uri 'self'")
        super().end_headers()
    def translate_path(self,path):
        return str(self._target)
    def send_head(self):
        if self.headers.get("Host") not in (f"127.0.0.1:{self.server.server_port}",f"localhost:{self.server.server_port}"):
            self.send_error(421);return None
        path=urllib.parse.unquote(urllib.parse.urlsplit(self.path).path)
        if "\x00" in path or "\\" in path:
            self.send_error(400);return None
        if path=="/":
            self.send_response(302);self.send_header("Location","/berlet-app/sh9/");self.end_headers();return None
        if path=="/__kistesho/status":
            raw=(self.mirror_root/"current.json").read_bytes()
            self.send_response(200);self.send_header("Content-Type","application/json");self.send_header("Content-Length",str(len(raw)));self.end_headers()
            import io
            return io.BytesIO(raw)
        if not path.startswith("/berlet-app/"):
            self.send_error(404);return None
        _,release=active(self.mirror_root)
        relative=path.removeprefix("/berlet-app/")
        if relative.endswith("/") or not relative: relative+="index.html"
        if not allowed_path(relative):
            self.send_error(404);return None
        target=(release/relative).resolve()
        if not target.is_relative_to(release.resolve()) or not target.is_file():
            self.send_error(404);return None
        self._target=target
        return super().send_head()
    def do_POST(self): self.send_error(405)
    def do_PUT(self): self.send_error(405)
    def do_DELETE(self): self.send_error(405)
    def do_PATCH(self): self.send_error(405)
    def log_message(self,fmt,*args): pass
def main():
    if os.getuid()==0: raise RuntimeError("RUN_AS_OWNER_NOT_ROOT")
    os.umask(0o077)
    parser=argparse.ArgumentParser()
    parser.add_argument("--root",type=pathlib.Path,default=BASE)
    sub=parser.add_subparsers(dest="action",required=True)
    sub.add_parser("audit")
    s=sub.add_parser("sync");s.add_argument("repo",type=pathlib.Path)
    server=sub.add_parser("serve");server.add_argument("--port",type=int,default=8879)
    args=parser.parse_args();root=args.root.expanduser().resolve()
    if args.action=="audit": print(json.dumps(audit(root),indent=2))
    elif args.action=="sync": print(json.dumps(sync(args.repo.resolve(),root),indent=2))
    else:
        active(root)
        with http.server.ThreadingHTTPServer(("127.0.0.1",args.port),functools.partial(Mirror,root=root)) as srv:
            print("kisteSHO: http://127.0.0.1:%d/berlet-app/sh9/"%args.port,flush=True)
            srv.serve_forever()
if __name__=="__main__": main()
