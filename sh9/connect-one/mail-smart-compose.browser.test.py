"""Isolated Smart Compose component; synthetic transport only, no live API."""
from pathlib import Path
from urllib.parse import urlsplit
from playwright.sync_api import expect, sync_playwright

ROOT=Path(__file__).resolve().parents[2]
SITE="https://compose.invalid"
PAGE="""<!doctype html><html lang="hu"><head><meta charset="utf-8"></head><body><section id="editor"><form><textarea name="body">Existing body and signature</textarea></form></section><script type="module">
import {attachSmartComposeDialog} from '/sh9/connect-one/mail-smart-compose-dialog.mjs';
window.abortScope=new AbortController();window.requests=[];window.allowed=true;window.hold=false;
const root=document.querySelector('#editor'),body=root.querySelector('textarea');
window.assistant=attachSmartComposeDialog({root,canEdit:()=>window.allowed,available:()=>window.allowed,signal:window.abortScope.signal,
generateDraft:async (request,signal,consent)=>{window.requests.push({request,consent});if(window.hold)await new Promise(r=>window.release=r);return {version:request.version,requestId:request.requestId,draft:'Köszönöm a segítséget.',missingFacts:[]}},
insert:draft=>{body.value=draft+'\\n\\n'+body.value;return 'inserted'}});
</script></body></html>"""
def route(r):
    url=urlsplit(r.request.url)
    if url.netloc!="compose.invalid":
        return r.abort()
    if url.path=="/":
        return r.fulfill(content_type="text/html; charset=utf-8",body=PAGE)
    file=ROOT / url.path.lstrip("/")
    if file.is_file() and file.suffix==".mjs":
        return r.fulfill(content_type="text/javascript",body=file.read_text())
    return r.abort()

with sync_playwright() as p:
    browser=p.chromium.launch()
    page=browser.new_page(viewport={"width":360,"height":800},is_mobile=True,has_touch=True)
    page.route("**/*",route)
    page.goto(SITE)
    launch=page.get_by_role("button",name="Levél írása Lénával",exact=True)
    expect(launch).to_be_enabled()
    launch.click()
    dialog=page.get_by_role("dialog")
    expect(dialog).to_be_visible()
    expect(dialog.get_by_role('heading',name='Smart Compose by Léna')).to_be_visible()
    expect(dialog.locator('header .co-ai-mark')).to_have_count(1)
    expect(dialog.locator('header .co-ai-wave')).to_have_count(1)
    expect(dialog.locator('header .co-ai-wave')).to_have_attribute('aria-hidden','true')
    expect(dialog.locator('.co-ai-version')).to_have_text('UI 2.0')
    expect(dialog.locator('footer [data-reply-action=generate] svg')).to_have_count(1)
    generate=dialog.get_by_role("button",name="Készítés",exact=True)
    expect(generate).to_be_disabled()
    dialog.locator('[name=instruction]').fill("Írj rövid köszönőlevelet.")
    generate.click()
    expect(dialog.locator('[name=preview]')).to_have_value("Köszönöm a segítséget.")
    assert page.evaluate("window.requests.length")==1
    wire=page.evaluate("window.requests[0]")
    assert wire["consent"]=="reviewed_compose_v1"
    assert set(wire["request"])=={"version","requestId","operation","instruction","language","tone","length","preview"}
    assert wire["request"]["preview"] is None
    apply=dialog.get_by_role("button",name="Beillesztés")
    expect(apply).to_be_disabled()
    dialog.get_by_role("checkbox").check()
    expect(apply).to_be_enabled()
    apply.click()
    expect(dialog).to_be_hidden()
    expect(page.locator('[name=body]')).to_have_value("Köszönöm a segítséget.\n\nExisting body and signature")
    launch.click()
    dialog.locator('[name=instruction]').fill("Írj egy köszönőlevelet.")
    page.evaluate("window.hold=true")
    generate.click()
    page.wait_for_function("typeof window.release==='function'")
    page.evaluate("window.allowed=false;window.abortScope.abort();window.release()")
    expect(dialog).to_be_hidden()
    expect(launch).to_be_disabled()
    expect(page.locator('[name=body]')).to_have_value("Köszönöm a segítséget.\n\nExisting body and signature")
    browser.close()
print("PASS: explicit prompt, isolated wire, review, insertion, cancellation and profile revocation")
