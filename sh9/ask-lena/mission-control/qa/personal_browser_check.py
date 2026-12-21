import json, os, subprocess, time
from pathlib import Path
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1]
p=subprocess.Popen(["node", "personal-browser-fixture.mjs"],cwd=ROOT,stdout=subprocess.PIPE,stderr=subprocess.PIPE,text=True)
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
        page.wait_for_function("document.querySelector('#private-login').hidden")
        page.locator("#open-create").click()
        page.locator("#name").fill("Browser test")
        page.locator("#objective").fill("Create a standalone module")
        page.locator("#scope").fill("Pure functions")
        page.locator("#excluded").fill("Production")
        task=page.locator("#milestones .card").first
        inputs=task.locator("input")
        inputs.nth(0).fill("First module")
        inputs.nth(1).fill("sh9/browser-test.mjs")
        inputs.nth(3).fill("solve")
        task.locator("textarea").nth(0).fill("Return x+1")
        task.locator("textarea").nth(1).fill(json.dumps([{"input":1,"throws":False,"expected":2},{"input":2,"throws":False,"expected":3},{"input":3,"throws":False,"expected":4}]))
        page.locator("#review").click()
        page.wait_for_function("document.querySelector('#mc-mission-name').textContent==='Browser test'")
        page.locator(".mission-card input[type=checkbox]").check()
        page.locator(".mission-card button.primary").click()
        page.wait_for_function("document.querySelector('#mc-progress').textContent.includes('1/1')",timeout=15000)
        assert "QA PASS" in page.locator("#mc-milestones").inner_text()
        assert not errors,errors
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth+2")
        browser.close()
    print("PERSONAL_BROWSER_SMOKE=PASS (synthetic inference, actual authenticated API)")
finally:
    p.terminate()
    try: p.wait(timeout=10)
    except subprocess.TimeoutExpired: p.kill()
    err=p.stderr.read()
    if err: print(err)
