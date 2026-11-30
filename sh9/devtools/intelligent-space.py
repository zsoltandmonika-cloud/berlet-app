#!/usr/bin/env python3
"""SHO Intelligent Space: inspect HTML and annotate safe layout roles.
Default: read-only inventory. --apply requires explicit paths or --all-eligible.
No DOM reparenting, JS rewrite, external services or modification of mobile CSS.
"""
import argparse
import json
import re
from pathlib import Path
from html.parser import HTMLParser
from dataclasses import dataclass, field

ROOT = Path(__file__).resolve().parents[2]
LINK = '<link rel="stylesheet" media="(min-width:1050px)" href="/berlet-app/sh9/shared/sho-intelligent-space-v1.css?v=1">'
VOID = set("area base br col embed hr img input link meta param source track wbr".split())

@dataclass
class Node:
    tag: str
    attrs: dict
    start: int
    end: int
    children: list = field(default_factory=list)
    def cls(self, name):
        return name in (self.attrs.get("class") or "").split()

class DOM(HTMLParser):
    def __init__(self, source):
        super().__init__(convert_charrefs=False)
        self.offsets = [0]
        self.offsets += [m.end() for m in re.finditer("\n", source)]
        self.root = Node("document", {}, 0, 0)
        self.stack = [self.root]
        self.feed(source)
    def handle_starttag(self, tag, attrs):
        line, col = self.getpos()
        start = self.offsets[line-1] + col
        n = Node(tag, dict(attrs), start, start + len(self.get_starttag_text()))
        self.stack[-1].children.append(n)
        if tag not in VOID:
            self.stack.append(n)
    def handle_startendtag(self, tag, attrs):
        self.handle_starttag(tag, attrs)
        if tag not in VOID:
            self.stack.pop()
    def handle_endtag(self, tag):
        for i in range(len(self.stack)-1, 0, -1):
            if self.stack[i].tag == tag:
                del self.stack[i:]
                return

def one(items):
    return items[0] if len(items) == 1 else None

def child(node, pred):
    return one([n for n in node.children if pred(n)]) if node else None

def walk(node):
    yield node
    for ch in node.children:
        yield from walk(ch)

def classify(src):
    d = DOM(src)
    html = child(d.root, lambda n:n.tag=="html")
    body = child(html, lambda n:n.tag=="body")
    if not body:
        return None, [], "no unique body"
    shell = child(body, lambda n:n.cls("shell") and n.tag in ("main","div"))
    if not shell:
        return None, [], "no unique supported shell"
    if shell.tag=="main":
        hero=child(shell, lambda n:n.tag=="section" and n.cls("hero"))
        info=child(shell, lambda n:n.tag=="section" and n.cls("info"))
        controls=child(shell, lambda n:n.tag=="section" and n.cls("module-board"))
        grid=child(controls, lambda n:n.cls("module-grid"))
        dock=child(shell, lambda n:n.tag=="nav" and n.attrs.get("data-sh9-golden-bottom-nav")=="on")
        if all((hero,info,controls,grid,dock)) and len(grid.children)>=4 and all(n.tag in ("button","a") for n in grid.children):
            # The existing dashboard stylesheet handles the approved launcher
            # visuals. The engine is not allowed to activate an absent adapter.
            if "sho-desktop-layout-v1.css" not in src:
                return None, [], "dashboard adapter not installed"
            return "dashboard", [(html,"data-sho-space","dashboard"),(shell,"data-space-role","shell"),(hero,"data-space-role","support"),(info,"data-space-role","information"),(controls,"data-space-role","controls"),(dock,"data-space-role","dock")], "semantic dashboard"
    main=child(shell, lambda n:n.tag=="main")
    hero=child(main, lambda n:n.tag=="section" and (n.cls("hero") or n.cls("guardian-hero")))
    panel=child(main, lambda n:n.tag=="section" and n.cls("map-card"))
    canvas=child(panel, lambda n:n.tag=="div" and n.attrs.get("role")=="region" and re.search(r"map",n.attrs.get("id",""),re.I))
    dock=one([n for n in body.children if n.tag=="nav" and n.attrs.get("id")=="guardianHHNav"]) or one([n for n in walk(shell) if n.tag=="nav" and (n.attrs.get("id")=="guardianHHNav" or n.attrs.get("data-sh9-golden-bottom-nav")=="on")])
    if all((main,hero,panel,canvas,dock)):
        roles=[(html,"data-sho-space","workspace"),(shell,"data-space-role","shell"),(main,"data-space-role","layout"),(hero,"data-space-role","support"),(panel,"data-space-role","primary"),(canvas,"data-space-role","canvas"),(dock,"data-space-role","dock")]
        side=child(main, lambda n:n.tag=="section" and n.cls("hh-transit-panel") and n.start>panel.start)
        if side and any(n.tag in ("button","input","select") for n in walk(side)):
            roles.append((side,"data-space-role","secondary"))
        return "workspace",roles,"semantic map workspace"
    return None, [], "unknown or ambiguous composition; no rewrite"

def transform(src, roles):
    changes=[]
    for node,key,value in roles:
        old=node.attrs.get(key)
        if key in node.attrs:
            if old!=value:
                raise ValueError("conflicting role "+key)
            continue
        if src[node.end-1]!=">":
            raise ValueError("unexpected tag ending")
        changes.append((node.end-1,' '+key+'="'+value+'"'))
    if LINK not in src:
        if "sho-intelligent-space-v1.css" in src or src.count("</head>")!=1:
            raise ValueError("ambiguous stylesheet insertion")
        changes.append((src.index("</head>"),LINK+"\n"))
    for offset,value in sorted(changes,reverse=True):
        src=src[:offset]+value+src[offset:]
    return src

def main():
    p=argparse.ArgumentParser()
    p.add_argument("--path",action="append",default=[])
    p.add_argument("--apply",action="store_true")
    p.add_argument("--all-eligible",action="store_true")
    args=p.parse_args()
    if args.apply and not (args.path or args.all_eligible):
        p.error("--apply requires explicit --path or --all-eligible")
    paths=[(ROOT/x).resolve() for x in args.path] if args.path else sorted(x for d in ("sh9","healthhub") for x in (ROOT/d).rglob("*.html") if not set(x.relative_to(ROOT).parts)&{"node_modules","tests","devtools","archive","backup"})
    report=[]
    for path in paths:
        if not path.is_relative_to(ROOT) or not path.is_file() or path.suffix!=".html":
            raise ValueError("invalid input "+str(path))
        relative=path.relative_to(ROOT)
        if re.fullmatch(r"family-guard-v\d+\.html",path.name) and relative.parts[:2]==("healthhub","guardian"):
            report.append({"path":str(relative),"kind":None,"reason":"historical snapshot; protected from batch","status":"excluded"})
            continue
        src=path.read_bytes().decode("utf-8")
        kind,roles,reason=classify(src)
        row={"path":str(path.relative_to(ROOT)),"kind":kind,"reason":reason,"status":"review"}
        if kind:
            try:
                new=transform(src,roles)
                kind2,roles2,_=classify(new)
                if kind2!=kind or transform(new,roles2)!=new:
                    raise ValueError("non-idempotent transform")
                row["status"]="already-integrated" if new==src else "eligible"
                if args.apply and new!=src:
                    path.write_bytes(new.encode("utf-8"))
                    row["status"]="applied"
            except ValueError as e:
                row.update(status="review",reason=str(e))
        report.append(row)
    print(json.dumps({"pages":report,"counts":{k:sum(r["status"]==k for r in report) for k in ("eligible","already-integrated","applied","review","excluded")}},indent=2,ensure_ascii=False))

if __name__=="__main__":
    main()
