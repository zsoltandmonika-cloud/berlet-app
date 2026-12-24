#!/usr/bin/env python3
"""SHO Rose Gold Pixel Tossing. Developer utility; never deploys or edits live UI.
Run from the checkout with Python 3. Raster commands require Pillow.
"""
import argparse, colorsys, hashlib, json, re
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
BASELINE = ROOT / "sh9/shared/golden-standard-v23.json"
LEGACY = ROOT / "sh9/shared/quiet-luxury-tokens-v1.json"
SCOPE = 'html[data-sho-quiet-luxury="on"][data-ql-complex-owner="m"]'
HEX = re.compile(r"(?<![\w-])#[0-9a-fA-F]{8}\b|(?<![\w-])#[0-9a-fA-F]{6}\b|(?<![\w-])#[0-9a-fA-F]{3}\b")
FILTER = re.compile(r"\b(?:sepia|hue-rotate)\([^)]*\)", re.I)
SKIP = {".git", "node_modules", "vendor", "artifacts", "tests", "__pycache__", "tools"}
ROLES = {"--ql-bg", "--ql-surface", "--ql-primary", "--ql-highlight",
         "--ql-edge", "--ql-glow", "--ql-text", "--ql-muted",
         "--ql-glass", "--ql-shadow", "--sho-bar-edge", "--sho-bar-surface",
         "--sho-bar-shadow", "--sho-bar-metal"}
PROPS = {"background", "background-color", "background-image", "border-color",
         "box-shadow", "color", "outline-color", "fill", "stroke", "filter"}
def inside(p):
    p = (ROOT / p).resolve()
    if not p.is_relative_to(ROOT):
        raise ValueError("Path must stay inside the checkout")
    return p
def sha(data):
    return hashlib.sha256(data).hexdigest()
def palette():
    data = json.loads(BASELINE.read_text(encoding="utf-8"))
    return data["profiles"]["m"]["tokens"]
def hsv(s):
    h = s.lstrip("#")
    if len(h) == 3:
        h = "".join(c*2 for c in h)
    return colorsys.rgb_to_hsv(*(int(h[i:i+2],16)/255 for i in (0,2,4)))
def suspect(h,s,v):
    # Candidate only. Intent cannot be inferred from hue.
    return s >= .19 and v >= .14 and (0.54 <= h <= .84 or .035 <= h <= .13)
def audit(paths):
    tokens = palette()
    legacy = json.loads(LEGACY.read_text(encoding="utf-8"))
    protected = {v.lower() for v in legacy["semantic"].values()}
    approved = {m.group().lower() for v in tokens.values() for m in HEX.finditer(v)}
    rows = []
    for arg in paths:
        base = inside(arg)
        if not base.exists():
            raise ValueError("Missing audit path: " + arg)
        files = [base] if base.is_file() else sorted(base.rglob("*"))
        for p in files:
            if not p.is_file() or p.suffix.lower() not in {".css",".html",".svg"}:
                continue
            if SKIP.intersection(p.relative_to(ROOT).parts):
                continue
            txt = p.read_text(encoding="utf-8", errors="replace")
            colors = Counter()
            for m in HEX.finditer(txt):
                c = m.group().lower()
                if c[:7] in protected or c in approved:
                    continue
                if suspect(*hsv(c)):
                    colors[c] += 1
            filters = Counter(FILTER.findall(txt))
            if colors or filters:
                rows.append({"file": str(p.relative_to(ROOT)), "sha256": sha(p.read_bytes()),
                             "candidate_colors": dict(colors), "filters": dict(filters)})
    return {"reference": str(BASELINE.relative_to(ROOT)), "profile": "m",
            "mode": "read-only; candidates, not verified defects", "files": rows}
def write_new(path, data):
    p = inside(path)
    p.parent.mkdir(parents=True, exist_ok=True)
    with p.open("xb") as f:
        f.write(data)
def override(plan):
    """Emit a reviewable CSS candidate; no automatic installation.
    Each rule uses a verified module selector and an approved material token.
    """
    tokens = palette()
    rules = []
    for rule in plan["rules"]:
        selector = rule["selector"].strip()
        if not selector.startswith('body[data-lp-module="'):
            raise ValueError("Explicit module selector required")
        if any(c in selector for c in "{},;@\n\r") or "data-ql-complex-owner" in selector:
            raise ValueError("One module-local selector per rule")
        # No functional/status/map/brand selectors or wildcard targeting.
        if re.search(r"(?i)(status|rag|danger|success|warning|map|marker|logo|badge|\.fav\b|\*)",selector):
            raise ValueError("Protected selector")
        decl = []
        for prop, role in rule["declarations"].items():
            if prop not in PROPS:
                raise ValueError("Unsupported property: " + prop)
            if prop == "filter":
                if role != "none":
                    raise ValueError("Only removal of a color filter is allowed")
                value = "none"
            else:
                if role not in ROLES or role not in tokens:
                    raise ValueError("Use a Golden Standard material token")
                value = tokens[role]
            decl.append("  "+prop+": "+value+" !important;")
        rules.append(SCOPE+" "+selector+" {\n"+"\n".join(decl)+"\n}")
    return ("/* Generated Rose Gold candidate. Review before wiring. */\n"+
            "\n".join(rules)+"\n").encode()
def recolor(source, output, family, strength, mask=None):
    """Preserve pixel positions, dimensions, text, luminance and alpha.
    Only synthetic UI art, selected hue range, optionally a grayscale mask.
    Always write a new WebP candidate; never overwrite existing artwork.
    """
    from PIL import Image, ImageOps
    src = inside(source)
    out = inside(output)
    if src == out or out.suffix.lower() != ".webp":
        raise ValueError("Use a new WebP destination")
    if out.exists():
        raise FileExistsError(out)
    if not 0 <= strength <= 1:
        raise ValueError("strength must be 0..1")
    im = ImageOps.exif_transpose(Image.open(src)).convert("RGBA")
    if mask:
        mat = Image.open(inside(mask)).convert("L")
        if mat.size != im.size:
            raise ValueError("Mask must match artwork dimensions")
    else:
        mat = Image.new("L", im.size, 255)
    target_h, target_s, _ = hsv(palette()["--ql-primary"])
    def convert(px, opacity):
        r,g,b,a = px
        h,s,v = colorsys.rgb_to_hsv(r/255,g/255,b/255)
        lo,hi = (.54,.84) if family == "violet" else (.035,.13)
        # Keep low saturation text, deep blacks and unrelated colors unchanged.
        if a == 0 or s < .19 or v < .14 or not lo <= h <= hi:
            return px
        w = strength * opacity/255 * min(1,(s-.19)/.16)
        delta = (target_h-h+.5)%1-.5
        h2 = (h + w*delta)%1
        s2 = s*(1-w) + min(s,target_s*1.35)*w
        rgb = colorsys.hsv_to_rgb(h2,s2,v)
        return tuple(round(x*255) for x in rgb)+(a,)
    im.putdata([convert(px,m) for px,m in zip(im.getdata(),mat.getdata())])
    out.parent.mkdir(parents=True, exist_ok=True)
    with out.open("xb") as f:
        im.save(f, "WEBP", quality=93, method=6)
    return {"source":str(src.relative_to(ROOT)), "source_sha256":sha(src.read_bytes()),
            "candidate":str(out.relative_to(ROOT)), "candidate_sha256":sha(out.read_bytes()),
            "dimensions":list(im.size), "profile":"m", "family":family,
            "strength":strength, "status":"preview; no deployment"}
def main():
    ap = argparse.ArgumentParser(description=__doc__)
    sp = ap.add_subparsers(dest="cmd", required=True)
    a = sp.add_parser("audit"); a.add_argument("paths", nargs="+")
    o = sp.add_parser("override"); o.add_argument("plan"); o.add_argument("output")
    r = sp.add_parser("recolor"); r.add_argument("source"); r.add_argument("output")
    r.add_argument("--family",choices=["violet","amber"],required=True)
    r.add_argument("--strength",type=float,default=.85); r.add_argument("--mask")
    x = ap.parse_args()
    if x.cmd == "audit":
        result = audit(x.paths)
    elif x.cmd == "override":
        write_new(x.output,override(json.loads(inside(x.plan).read_text(encoding="utf-8"))))
        result = {"candidate":x.output,"status":"preview; no deployment"}
    else:
        result = recolor(x.source,x.output,x.family,x.strength,x.mask)
    print(json.dumps(result,ensure_ascii=False,indent=2))
if __name__ == "__main__":
    main()
