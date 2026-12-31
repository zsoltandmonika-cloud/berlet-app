#!/usr/bin/env python3
"""Generate native widget PNGs from the existing reviewed Connect One registry.
No per-message network access, no independent registry maintenance, no private data.
Run at build time with Node and Playwright Chromium installed.
"""
import json
import pathlib
import re
import subprocess
import tempfile
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parents[3]
SOURCE = "879276e40857d51dc6580913a4a251adf0751db5"
FILES = ("sender-brand-v1.mjs", "sender-brand-pack-manual-v1.mjs", "sender-brand-pack-v2.mjs")
OUT = ROOT / "healthhub/android-bridge/app/src/main/assets/co-widget-brands"
KEY = re.compile(r"[a-z0-9][a-z0-9_-]{0,63}")
DOMAIN = re.compile(r"[a-z0-9](?:[a-z0-9.-]{0,251}[a-z0-9])?")
with tempfile.TemporaryDirectory() as work:
    root = pathlib.Path(work)
    for name in FILES:
        data = subprocess.check_output(["git", "show", f"{SOURCE}:sh9/connect-one/{name}"], cwd=ROOT, text=True)
        if name == FILES[0]:
            data += "\nexport {logos,domains};\n"
        (root / name).write_text(data, encoding="utf-8")
    runner = root / "export.mjs"
    runner.write_text("""import {logos,domains,senderBrandForHint} from './sender-brand-v1.mjs';
console.log(JSON.stringify({logos,domains:Object.fromEntries(domains),
hint:senderBrandForHint('adopraxis','menedzserpraxis.hu')?.key}));
""", encoding="utf-8")
    data = json.loads(subprocess.check_output(["node", str(runner)], cwd=ROOT, text=True))
logos, domains, hint = data["logos"], data["domains"], data["hint"]
assert 0 < len(logos) <= 300 and 0 < len(domains) <= 1000
assert all(KEY.fullmatch(k) for k in logos)
assert all(DOMAIN.fullmatch(d) and k in logos for d, k in domains.items())
assert hint == "adopraxis" and hint in logos
assert all(isinstance(s, str) and len(s) <= 500000 and s.startswith(("data:image/svg+xml,", "data:image/png;base64,", "data:image/webp;base64,", "data:image/jpeg;base64,")) for s in logos.values())
OUT.mkdir(parents=True, exist_ok=True)
for old in OUT.glob("*.png"):
    old.unlink()
with sync_playwright() as p:
    browser = p.chromium.launch()
    context = browser.new_context(viewport={"width": 96, "height": 96}, device_scale_factor=1, offline=True)
    context.route("**/*", lambda route: route.abort())
    page = context.new_page()
    page.set_content("""<html><body style="margin:0;background:transparent"><img id="logo" style="width:96px;height:96px;object-fit:contain;display:block"></body></html>""")
    for key, src in sorted(logos.items()):
        ok = page.evaluate("""async src => {const img=document.getElementById('logo');img.src=src;try{await img.decode();return img.naturalWidth>0&&img.naturalHeight>0}catch{return false}}""", src)
        if not ok:
            raise RuntimeError(f"Unrenderable approved asset: {key}")
        target = OUT / (key + ".png")
        page.locator("#logo").screenshot(path=str(target), omit_background=True)
        assert 0 < target.stat().st_size < 100000
    browser.close()
(OUT / "manifest.json").write_text(json.dumps({"version":1,"sourceCommit":SOURCE,"domains":domains,"hint":hint},sort_keys=True,separators=(",",":"))+"\n",encoding="utf-8")
print(f"Exported {len(logos)} approved local assets and {len(domains)} exact domains.")
