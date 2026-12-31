"""Independent browser vs pinned server parser parity, only synthetic HTML."""
import json
from pathlib import Path
import subprocess
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[4]
HERE=Path(__file__).resolve().parent
cases=json.loads((HERE/'fixtures.json').read_text())
run=subprocess.run(['node',str(HERE/'inert-mail-document.test.mjs'),'--parity-output'],capture_output=True,text=True,check=True)
server=dict(json.loads(next(x[len('PARITY:'):] for x in run.stdout.splitlines() if x.startswith('PARITY:'))))
unexpected=[]
with sync_playwright() as p:
    browser=p.chromium.launch(headless=True)
    ctx=browser.new_context()
    def route(r):
        u=urlsplit(r.request.url)
        if u.netloc=='parser.invalid' and u.path=='/':
            return r.fulfill(content_type='text/html',body='<!doctype html><title>Fixture</title>')
        if u.netloc=='parser.invalid' and u.path.startswith('/sh9/connect-one/') and u.path.endswith('.mjs'):
            f=(ROOT/u.path[1:]).resolve()
            if f.is_relative_to(ROOT) and f.is_file():return r.fulfill(content_type='text/javascript',body=f.read_text())
        unexpected.append(r.request.url);r.abort()
    ctx.route('**/*',route)
    page=ctx.new_page();page.goto('https://parser.invalid/')
    result=page.evaluate("""async cases=>{
      const {openedText}=await import('/sh9/connect-one/mail-assisted-reply-v1.mjs');
      return cases.map(([name,html])=>{try{return [name,openedText({body:html,bodyFormat:'html',bodyTruncated:false},document)]}catch{return [name,null]}});
    }""",cases)
    assert not unexpected,unexpected
    browser.close()
for name,actual in result:
    assert actual==server[name],(name,actual,server[name])
print(f'PASS {len(cases)} independent browser/server HTML parity cases, no remote resource requests')
