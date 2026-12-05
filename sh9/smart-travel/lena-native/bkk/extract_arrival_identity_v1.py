#!/usr/bin/env python3
"""Read the same official GTFS ZIP as v1106; export raw identity rows for candidate validation.
No network, no deployment, no secret access. Stream stop_times once for both lines."""
import argparse
import datetime as dt
import hashlib
import json
import pathlib
import zipfile
from build_bkk_snapshot_v1105 import table, MAX_ZIP_BYTES, REQUIRED

KEYS = {"tram:17": ("17", {"3170"}), "tram:19": ("19", {"3190"})}
MAX_ROWS = 800_000
MAX_TRIPS = 60_000
MAX_OUTPUT = 128 * 1024 * 1024

def extract(path, catalog, out):
    if path.stat().st_size > MAX_ZIP_BYTES:
        raise ValueError("ZIP too large")
    with zipfile.ZipFile(path) as z:
        entries = z.infolist()
        names = [e.filename.split("/")[-1].lower() for e in entries if not e.is_dir()]
        if len(entries) > 100 or sum(e.file_size for e in entries) > 800*1024*1024 or len(names) != len(set(names)):
            raise ValueError("ZIP structure or expansion limit")
        if not REQUIRED.issubset(names) or z.testzip() is not None:
            raise ValueError("ZIP missing mandatory files or CRC failure")
        rows = {k: [] for k in ("routes", "trips", "stopTimes", "calendar", "calendarDates", "frequencies")}
        mapping = {}
        for key,(short,ids) in KEYS.items():
            matches = [r for r in catalog["routes"] if r["mode"]+":"+r["id"] == key]
            if len(matches) != 1 or set(matches[0]["gtfsRouteIds"]) != ids:
                raise ValueError("Published route mapping changed: "+key)
            for raw in ids:
                if raw in mapping: raise ValueError("Duplicate raw route")
                mapping[raw] = short
        seen_routes = set()
        for r in table(z,"routes.txt"):
            raw = r.get("route_id")
            if raw in mapping:
                if raw in seen_routes or r.get("route_type") != "0" or r.get("route_short_name","").strip() != mapping[raw]:
                    raise ValueError("Official raw route/type mismatch")
                seen_routes.add(raw)
                rows["routes"].append({k:r.get(k,"") for k in ("route_id","route_short_name","route_type")})
        if seen_routes != set(mapping): raise ValueError("Missing selected official routes")
        selected, services = set(), set()
        for r in table(z,"trips.txt"):
            if r.get("route_id") not in mapping: continue
            trip = r.get("trip_id")
            if not trip or trip in selected: raise ValueError("Missing or duplicated selected trip ID")
            selected.add(trip)
            services.add(r.get("service_id"))
            if len(selected) > MAX_TRIPS: raise ValueError("Trip capacity exceeded")
            rows["trips"].append({k:r.get(k,"") for k in ("route_id","trip_id","direction_id","service_id")})
        if not selected: raise ValueError("No trips")
        referenced = set()
        for r in table(z,"stop_times.txt"):
            if r.get("trip_id") not in selected: continue
            if len(rows["stopTimes"]) >= MAX_ROWS: raise ValueError("Stop-time capacity exceeded")
            referenced.add(r.get("stop_id"))
            rows["stopTimes"].append({k:r.get(k,"") for k in ("trip_id","stop_sequence","stop_id","arrival_time","departure_time")})
        existing = {r.get("stop_id") for r in table(z,"stops.txt") if r.get("stop_id") in referenced}
        if not referenced or existing != referenced: raise ValueError("Missing referenced official stops")
        for r in table(z,"calendar.txt"):
            if r.get("service_id") in services:
                rows["calendar"].append({k:r.get(k,"") for k in ("service_id","start_date","end_date","monday","tuesday","wednesday","thursday","friday","saturday","sunday")})
        for r in table(z,"calendar_dates.txt"):
            if r.get("service_id") in services:
                rows["calendarDates"].append({k:r.get(k,"") for k in ("service_id","date","exception_type")})
        for r in table(z,"frequencies.txt"):
            if r.get("trip_id") in selected:
                rows["frequencies"].append({"trip_id":r["trip_id"]})
        if sum(len(rows[k]) for k in ("calendar","calendarDates","frequencies")) > MAX_ROWS:
            raise ValueError("Calendar/frequency capacity exceeded")
    with path.open("rb") as f: digest=hashlib.file_digest(f,"sha256").hexdigest()
    result={"generatedAt":dt.datetime.now(dt.timezone.utc).isoformat(timespec="seconds"),"sourceSha256":digest,"catalog":catalog,"keys":list(KEYS),**rows}
    encoded=json.dumps(result,ensure_ascii=False,separators=(",",":")).encode()
    if len(encoded)>MAX_OUTPUT: raise ValueError("Intermediate data exceeds bound")
    out.write_bytes(encoded)
    print("Selected raw official trip rows:",len(rows["trips"]),"; stop-time rows:",len(rows["stopTimes"]))

if __name__=="__main__":
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("--zip",type=pathlib.Path,required=True)
    p.add_argument("--catalog",type=pathlib.Path,required=True)
    p.add_argument("--output",type=pathlib.Path,required=True)
    a=p.parse_args()
    extract(a.zip,json.loads(a.catalog.read_text(encoding="utf-8")),a.output)
