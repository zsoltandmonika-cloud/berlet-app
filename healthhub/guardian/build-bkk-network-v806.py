#!/usr/bin/env python3
"""Build BKK's complete searchable route/stop network from ONE official GTFS ZIP.

Static stop sequence graph, not a real-time or scheduled journey plan.
No guessed stops, coordinates, routes or personal data. Every distinct official
stop pattern per GTFS route/direction is retained; no branch is silently dropped.
"""
from __future__ import annotations
from collections import Counter, defaultdict
from datetime import datetime, timezone
from pathlib import Path
import csv
import io
import json
import math
import tempfile
import os
import zipfile

OUTPUT=Path(__file__).with_name("bkk-network-v806.json")
SOURCE="BKK Zrt., CC BY 4.0"
NON_ROUTABLE={"960","917","917A"}  # unverified night buses; 960 is advance-request Telebusz
MODES={"0":"tram","1":"metro","2":"rail","3":"bus","11":"trolley",
       "100":"rail","109":"hev","400":"metro","700":"bus","800":"trolley"}

def rows(z,filename):
    matched=[n for n in z.namelist() if n.lower().split("/")[-1]==filename]
    if len(matched)!=1:raise ValueError("Missing or ambiguous "+filename)
    with z.open(matched[0]) as raw:
        yield from csv.DictReader(io.TextIOWrapper(raw,encoding="utf-8-sig",newline=""))

def getmode(r):
    short=(r.get("route_short_name") or "").strip().upper()
    mode=MODES.get((r.get("route_type") or "").strip(),"other")
    if short.startswith("H") and short[1:].isdigit() and mode in ("rail","hev"):return "hev"
    if short.startswith("M") and short[1:].isdigit() and mode in ("rail","metro"):return "metro"
    return mode

def make_network(raw):
    with zipfile.ZipFile(io.BytesIO(raw)) as z:
        routes={}
        for r in rows(z,"routes.txt"):
            rid=(r.get("route_id") or "").strip()
            short=(r.get("route_short_name") or "").strip().upper()
            if not rid or not short or len(short)>16 or short in NON_ROUTABLE:continue
            routes[rid]=(short,getmode(r))
        if not routes:raise ValueError("BKK GTFS has no routes")
        # Read all active GTFS trips, then group by their actual directed stop
        # sequence. Shape IDs are not enough: a route can have branches that
        # share a shape or omit one, and those must not be silently discarded.
        trip_meta={}
        for t in rows(z,"trips.txt"):
            rid=(t.get("route_id") or "").strip()
            if rid not in routes:continue
            trip=(t.get("trip_id") or "").strip()
            if not trip:continue
            if trip in trip_meta:raise ValueError("Duplicate BKK GTFS trip_id")
            trip_meta[trip]=(rid,str(t.get("direction_id") or "0"),
                             (t.get("trip_headsign") or "")[:100])
        if not trip_meta:raise ValueError("BKK GTFS missing official trips")
        if len(trip_meta)>1000000:raise ValueError("BKK GTFS trip count exceeds safe network build limit")
        stopseq=defaultdict(list)
        for st in rows(z,"stop_times.txt"):
            trip=st.get("trip_id")
            if trip not in trip_meta:continue
            try:
                seq=int(st["stop_sequence"])
                stopid=st["stop_id"]
                if not stopid:continue
                stopseq[trip].append((seq,stopid))
            except (KeyError,ValueError):pass
        pattern_counts=Counter()
        for trip,(rid,direction,headsign) in trip_meta.items():
            ordered_ids=[]
            for _,sid in sorted(stopseq.get(trip,())):
                if sid and (not ordered_ids or ordered_ids[-1]!=sid):
                    ordered_ids.append(sid)
            if len(ordered_ids)<2:continue
            pattern_counts[(rid,direction,tuple(ordered_ids),headsign)]+=1
        if not pattern_counts:raise ValueError("BKK GTFS missing valid directed stop patterns")
        wanted={sid for (_rid,_direction,sequence,_headsign) in pattern_counts
                for sid in sequence}
        stops={}
        for st in rows(z,"stops.txt"):
            sid=st.get("stop_id")
            if sid not in wanted:continue
            try:
                lat=float(st["stop_lat"]);lng=float(st["stop_lon"])
                if not math.isfinite(lat) or not math.isfinite(lng) or not (45<=lat<=49 and 16<=lng<=23):continue
                stops[sid]=[sid,(st.get("stop_name") or "")[:90],round(lat,6),round(lng,6)]
            except (KeyError,ValueError):continue
        output=[]
        for (rid,direction,sequence,headsign),frequency in sorted(
                pattern_counts.items(),
                key=lambda item:(-item[1],item[0][0],item[0][1],item[0][3],item[0][2])):
            if any(sid not in stops for sid in sequence):continue
            ordered=[stops[sid] for sid in sequence]
            if len(ordered)<2:continue
            short,mode=routes[rid]
            output.append({"id":short,"mode":mode,"direction":direction,
                "gtfsRouteId":rid,"headsign":headsign,"stops":ordered})
        if len(output)<100:raise ValueError("Unexpectedly sparse full BKK network")
        present={x["id"] for x in output}
        if not {"260","17","19"}.issubset(present):raise ValueError("Missing baseline BKK routes")
        if len(output)>8000:raise ValueError("Unexpected full BKK network size")
        node_count=sum(len(route["stops"]) for route in output)
        if node_count>150000:raise ValueError(f"BKK route graph exceeds safe mobile node budget: {node_count}")
        output.sort(key=lambda r:(r["mode"],r["id"],r["direction"],r["headsign"],
                                  r["gtfsRouteId"],tuple(s[0] for s in r["stops"])))
        return {"schemaVersion":1,"source":SOURCE,
            "feedType":"BKK GTFS static route/stop patterns; NOT time-aware / real-time",
            "generatedAt":datetime.now(timezone.utc).isoformat(timespec="seconds"),
            "limitations":"All distinct GTFS stop patterns; no exact operating times, road/pathway walking, live transfers, or guaranteed service.",
            "routes":output}

def save_network(raw):
    doc=make_network(raw)
    serialized=json.dumps(doc,ensure_ascii=False,separators=(",",":"))+"\n"
    with tempfile.NamedTemporaryFile("w",encoding="utf-8",delete=False,dir=OUTPUT.parent) as temp:
        temp.write(serialized)
        name=temp.name
    os.replace(name,OUTPUT)
    print(f"v806 source-backed BKK network: {len(doc['routes'])} directed patterns / {len({(r['mode'],r['id']) for r in doc['routes']})} named routes / {len(serialized):,} bytes")
    return doc
