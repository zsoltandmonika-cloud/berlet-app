import json, os, subprocess, time
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
ROOT=Path(__file__).resolve().parents[1]
p=subprocess.Popen(["node", "oracle-clean-gauge-browser-fixture.mjs"],cwd=ROOT,stdout=subprocess.PIPE,stderr=subprocess.PIPE,text=True)
try:
    line=p.stdout.readline().strip()
    assert line.startswith("READY "),line
    ticket=line.split(" ",1)[1]
    with sync_playwright() as pw:
        browser=pw.chromium.launch(headless=True)
        page=browser.new_page(viewport={"width":390,"height":844})
        errors=[]
        page.on("pageerror",lambda e: errors.append(str(e)))
        page.goto("http://127.0.0.1:18792/#ticket="+ticket)
        expect(page.locator('#private-login')).to_be_hidden()
        gauge=page.locator("#mc-codex-premium-usage")
        expect(gauge).to_be_visible()
        expect(gauge.locator(".mc-usage-number")).to_have_text(["96%","25%"])
        expect(gauge.locator(".mc-usage-window").nth(0)).to_have_attribute("data-status","healthy")
        expect(gauge.locator(".mc-usage-window").nth(1)).to_have_attribute("data-status","warning")
        page.locator("#language").select_option("en")
        expect(gauge.locator(".mc-usage-label").first).to_have_text("5-hour · remaining")
        gauge.locator("summary").click()
        expect(gauge).to_contain_text("Purchased credits: 0")
        expect(gauge).to_contain_text("Budapest")
        gauge.locator("summary").click()
        for width,height in [(390,844),(412,915),(1440,900)]:
            page.set_viewport_size({"width":width,"height":height})
            assert gauge.bounding_box()["width"] <= width
            assert gauge.evaluate("(n)=>n.scrollWidth<=n.clientWidth+1")
        page.set_viewport_size({"width":390,"height":844})
        page.locator("#language").select_option("hu")
        expect(page.locator("#open-create")).to_be_disabled()
        expect(page.locator("#review")).to_be_disabled()
        assert page.evaluate("""async()=>{const p=await fetch('/api/projects').then(r=>r.json());const m=await fetch('/api/missions').then(r=>r.json());return p.mode==='clean-start'&&p.projects.length===0&&m.missions.length===0&&m.executionReady===false}""")
        assert not errors,errors
        assert page.locator('main').bounding_box()['width']<=392
        browser.close()
    print("CLEAN_GAUGE_BROWSER=PASS (synthetic quota, real authenticated API, execution disabled)")
finally:
    p.terminate()
    try: p.wait(timeout=10)
    except subprocess.TimeoutExpired: p.kill()
    err=p.stderr.read()
    if err: print(err)
