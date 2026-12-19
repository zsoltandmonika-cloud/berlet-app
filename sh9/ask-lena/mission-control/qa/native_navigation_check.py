"""M8 staged native route QA: actual Chromium, existing SHO manifest and service worker.
Minimal launcher fixture uses the exact staged live launcher spans. No live Ask Léna
runtime, private data, native OS installation, or production endpoints are exercised.
"""
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
from urllib.parse import urlparse
import json
import mimetypes
import subprocess
from playwright.sync_api import sync_playwright, expect

ROOT=Path(__file__).resolve().parents[1]
REPO=ROOT.parents[2]
PREFIX="/berlet-app/sh9/"
MODULE=PREFIX+"ask-lena/mission-control/"
# Read the actual baseline files at the pinned, verified main blobs via the checked-in
# branch files; assert manifest scope and narrow SW exclusions below.
manifest=(REPO/"sh9/manifest.webmanifest").read_text()
sw=(REPO/"sh9/sw.js").read_text()
data=json.loads(manifest)
assert data["id"]=="/berlet-app/sh9/" and data["scope"]=="/berlet-app/" and data["display"]=="standalone"
launcher=json.loads(subprocess.check_output(["node","--input-type=module","-e","import {nativeLauncher,nativeHandoff} from './native-launcher-patch.mjs'; console.log(JSON.stringify({nativeLauncher,nativeHandoff}));"],cwd=ROOT,text=True))
launcher_html=('<!doctype html><html><head><link rel="manifest" href="../manifest.webmanifest"></head><body><h1>Ask Léna launcher fixture</h1>'+launcher["nativeLauncher"]+'<script>const $=id=>document.getElementById(id);const profile=/^#[mz]$/.test(location.hash)?location.hash.slice(1):localStorage.getItem("hh-profile")==="m"?"m":"z";'+launcher["nativeHandoff"]+'</script></body></html>').encode()
class Handler(BaseHTTPRequestHandler):
    def do_GET(self):
        path=urlparse(self.path).path
        if path==PREFIX:
            self.reply(b'<html><head><link rel="manifest" href="manifest.webmanifest"></head><body>SHO fixture<script>navigator.serviceWorker.register("./sw.js",{scope:"./"})</script></body></html>',"text/html")
        elif path==PREFIX+"manifest.webmanifest":
            self.reply(manifest.encode(),"application/manifest+json")
        elif path==PREFIX+"sw.js":
            self.reply(sw.encode(),"text/javascript")
        elif path==PREFIX+"ask-lena/index.html":
            self.reply(launcher_html,"text/html")
        elif path.startswith(MODULE):
            name=path[len(MODULE):] or "index.html"
            if "/" in name or name.startswith(".") or not (ROOT/name).is_file() or not name.endswith((".html",".mjs")):
                self.send_error(404);return
            self.reply((ROOT/name).read_bytes(),"text/javascript" if name.endswith(".mjs") else "text/html")
        elif path=="/api/mission-control/dashboard":
            self.reply(b'{"error":"UNAUTHORIZED"}',"application/json",401)
        else:
            self.send_error(404)
    def reply(self,body,mime,status=200):
        self.send_response(status);self.send_header("Content-Type",mime);self.send_header("Cache-Control","no-store");self.end_headers();self.wfile.write(body)
server=ThreadingHTTPServer(("127.0.0.1",0),Handler)
origin=f"http://127.0.0.1:{server.server_port}"
Thread(target=server.serve_forever,daemon=True).start()
try:
    with sync_playwright() as pw:
        browser=pw.chromium.launch()
        for width,height in [(412,915),(1280,900)]:
            context=browser.new_context(viewport={"width":width,"height":height},is_mobile=width<500,has_touch=width<500)
            page=context.new_page()
            errors=[]
            page.on("pageerror",lambda e: errors.append(str(e)))
            page.goto(origin+PREFIX)
            page.evaluate("navigator.serviceWorker.ready")
            page.wait_for_function("navigator.serviceWorker.controller !== null")
            for profile,theme in [("m","rose"),("z","silver")]:
                page.goto(origin+PREFIX+"ask-lena/index.html#"+profile)
                link=page.locator("#missionControlPreview")
                expect(link).to_have_attribute("href","./mission-control/index.html#theme="+theme)
                link.click()
                expect(page).to_have_url(origin+MODULE+"index.html#theme="+theme)
                expect(page.locator("body")).to_have_attribute("data-theme",theme)
                expect(page.locator('link[rel="manifest"]')).to_have_attribute("href","../../manifest.webmanifest")
                expect(page.locator(".global-nav a")).to_have_attribute("href","../index.html#"+profile)
                assert len(context.pages)==1
                assert page.evaluate("document.documentElement.scrollWidth <= innerWidth + 1")
                expect(page.locator("#mc-lap")).to_have_text("--:--:--.---")
                expect(page.locator(".control-grid button:disabled")).to_have_count(4)
                # A private route and module must never enter the shell cache.
                assert page.evaluate("""async()=>{const r=await fetch('/api/mission-control/dashboard',{cache:'no-store'});return r.status}""")==401
                cached=page.evaluate("""async()=>{const out=[];for(const k of await caches.keys())for(const r of await (await caches.open(k)).keys())out.push(new URL(r.url).pathname);return out}""")
                assert not any("mission-control" in x or "/api/" in x for x in cached),cached
                page.locator(".global-nav a").click()
                expect(page).to_have_url(origin+PREFIX+"ask-lena/index.html#"+profile)
                assert len(context.pages)==1
            assert not errors,errors
            context.close()
            print(f"PASS staged native navigation, profile return and existing SW cache isolation {width}x{height}",flush=True)
        browser.close()
finally:
    server.shutdown();server.server_close()
