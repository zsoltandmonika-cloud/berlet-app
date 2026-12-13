#!/usr/bin/env python3
"""Independent 1/2B corridor supplement, from the existing verified official ZIP.
No private locations, no external paid API, no change to the original snapshot.
"""
import argparse
import datetime as dt
import hashlib
import json
import pathlib
import re
import unicodedata
from zoneinfo import ZoneInfo
import build_bkk_snapshot_v1105 as base
from validate_bkk_snapshot_v1106 import service_active

FILE = "bkk-family-12b-v1.json"
MANIFEST = "bkk-family-12b-manifest-v1.json"
MAX = 4 * 1024 * 1024
ROUTES = {"1", "2B"}
def norm(v):
    return " ".join(re.sub(r"[^a-z0-9]+", " ", "".join(c for c in unicodedata.normalize("NFD", v.lower()) if not unicodedata.combining(c))).split())
BECSI = norm("Bécsi út / Vörösvári út")
MESTER = norm("Mester utca / Könyves Kálmán körút")
HALLER = norm("Haller utca / Soroksári út")
PAIRS = {"1": {BECSI, MESTER}, "2B": {MESTER, HALLER}}
def make(zip_path, out, source_sha):
    if not re.fullmatch(r"[a-f0-9]{64}", source_sha):
        raise ValueError("Missing official source hash")
    with zip_path.open("rb") as stream:
        digest = hashlib.file_digest(stream, "sha256").hexdigest()
    if digest != source_sha:
        raise ValueError("ZIP provenance mismatch")
    now = dt.datetime.now(dt.timezone.utc).replace(microsecond=0)
    stamp = now.isoformat().replace("+00:00", "Z")
    today = now.astimezone(ZoneInfo("Europe/Budapest")).date()
    # Full source is processed in the CI runner only; the mobile supplement
    # retains only the two exact corridor endpoints for each official trip.
    base.MAX_OUTPUT = 32 * 1024 * 1024
    raw = base.build(zip_path, ROUTES, stamp)
    if set(raw["routes"]) != ROUTES or not raw["feedStart"] <= today.isoformat() or raw["feedEnd"] < (today + dt.timedelta(days=2)).isoformat():
        raise ValueError("Incomplete family calendar or routes")
    stops, trips, services, directions = {}, [], {}, set()
    for line, service, head, events, mode in raw["trips"]:
        if mode != "tram":
            continue
        selected = [(e, norm(raw["stops"][e[0]][0])) for e in events if norm(raw["stops"][e[0]][0]) in PAIRS[line]]
        if len(selected) < 2:
            continue
        first, name = selected[0]
        last = next((e for e, n in selected[1:] if n != name), None)
        if last is None or last[1] <= first[2]:
            continue
        for e in (first, last):
            stops[e[0]] = raw["stops"][e[0]]
        services[service] = raw["services"][service]
        trips.append([line, service, head, [first,last], mode])
        if any(service_active(services[service], today + dt.timedelta(days=i)) for i in range(3)):
            directions.add((line, name))
    if directions != {(line, name) for line, names in PAIRS.items() for name in names} or not 1 <= len(trips) <= 20000:
        raise ValueError("No complete official 1/2B corridor in both directions")
    data = {k:raw[k] for k in ("schema","source","sourceUrl","license","generatedAt","coverage","live","feedStart","feedEnd","routes")}
    data.update(stops=stops, trips=trips, services=services, routes=sorted({t[0] for t in trips}))
    content = json.dumps(data, ensure_ascii=False, separators=(",",":")).encode()
    if len(content)>MAX:
        raise ValueError("Family corridor mobile payload too large")
    out.mkdir(parents=True,exist_ok=True)
    (out/FILE).write_bytes(content)
    manifest = {"schema":"sh9.bkk.family12b/1","filename":FILE,"sha256":hashlib.sha256(content).hexdigest(),"sourceSha256":source_sha,"bytes":len(content),"validatedAt":stamp,"generatedAt":stamp,"source":raw["source"],"license":raw["license"],"routes":data["routes"],"feedStart":raw["feedStart"],"feedEnd":raw["feedEnd"],"tripCount":len(trips),"live":False}
    (out/MANIFEST).write_text(json.dumps(manifest,ensure_ascii=False,indent=2)+"\n",encoding="utf-8")
    print("BKK family 1/2B supplement:",len(trips),"official corridor trips,",len(content),"bytes")
if __name__ == "__main__":
    p=argparse.ArgumentParser()
    p.add_argument("--zip",type=pathlib.Path,required=True)
    p.add_argument("--output",type=pathlib.Path,required=True)
    p.add_argument("--source-sha256",required=True)
    a=p.parse_args()
    make(a.zip,a.output,a.source_sha256)
