#!/usr/bin/env python3
"""Build a complete, route-ID-safe, lazy-loaded BKK GTFS timetable.

Each route/service-day shard is small and independently validated by the client.
Only official planned stop times are included. This is NOT realtime vehicle data.
"""
from __future__ import annotations

from collections import defaultdict
from datetime import date, datetime, time, timedelta, timezone
from pathlib import Path
from zoneinfo import ZoneInfo
import csv
import hashlib
import io
import json
import os
import re
import shutil
import tempfile
import zipfile

HERE = Path(__file__).resolve().parent
OUTPUT_DIR = HERE / "bkk-timetable-v1172"
SOURCE = "BKK Zrt., CC BY 4.0"
FEED_TYPE = "BKK GTFS route/day shard - planned departures, NOT realtime"
LOCAL = ZoneInfo("Europe/Budapest")
DAYS_BEFORE = 1
DAYS_AFTER = 3
MAX_ZIP_BYTES = 512 * 1024 * 1024
MAX_EXPANDED_BYTES = 900 * 1024 * 1024
MAX_SHARD_BYTES = 8 * 1024 * 1024
MAX_TOTAL_BYTES = 140 * 1024 * 1024
MAX_ROUTES = 8000
MAX_TRIPS = 2_000_000
NON_ROUTABLE = {"960", "917", "917A"}
MODES = {
    "0": "tram", "1": "metro", "2": "rail", "3": "bus",
    "11": "trolley", "100": "rail", "109": "hev",
    "400": "metro", "700": "bus", "800": "trolley",
}
ROUTE_ID = re.compile(r"^[^\x00-\x1f<>]{1,100}$")


def rows(zf: zipfile.ZipFile, filename: str, required: bool = True):
    matches = [name for name in zf.namelist()
               if name.split("/")[-1].lower() == filename.lower()]
    if not matches and not required:
        return
    if len(matches) != 1:
        raise ValueError(f"Missing or ambiguous GTFS {filename}")
    info = zf.getinfo(matches[0])
    cap = 700 if filename == "stop_times.txt" else 180
    if info.file_size > cap * 1024 * 1024:
        raise ValueError(f"{filename}: expanded member exceeds safety limit")
    with zf.open(matches[0]) as stream:
        yield from csv.DictReader(io.TextIOWrapper(stream, encoding="utf-8-sig", newline=""))


def route_mode(row: dict) -> str:
    short = (row.get("route_short_name") or "").strip().upper()
    mode = MODES.get((row.get("route_type") or "").strip(), "other")
    if short.startswith("H") and short[1:].isdigit() and mode in ("rail", "hev"):
        return "hev"
    if short.startswith("M") and short[1:].isdigit() and mode in ("rail", "metro"):
        return "metro"
    return mode


def gtfs_date(value: str | None) -> date | None:
    try:
        if not value or not re.fullmatch(r"\d{8}", value):
            return None
        return date(int(value[:4]), int(value[4:6]), int(value[6:8]))
    except ValueError:
        return None


def gtfs_stop_rule(value: str | None) -> int:
    try:
        text = (value or "").strip()
        if not text:
            return 0
        number = int(text)
        return number if 0 <= number <= 4 else 4
    except (AttributeError, TypeError, ValueError):
        return 4


def gtfs_minute(value: str | None) -> int | None:
    try:
        if not value:
            return None
        fields = value.split(":")
        if len(fields) != 3:
            return None
        hour, minute, second = map(int, fields)
        if not 0 <= hour <= 47 or not 0 <= minute < 60 or not 0 <= second < 60:
            return None
        return hour * 60 + minute + (1 if second >= 30 else 0)
    except (AttributeError, TypeError, ValueError):
        return None


def active_service(service: str, day: date, calendar: dict, exceptions: dict) -> bool:
    override = exceptions.get(service, {}).get(day)
    if override is not None:
        return override
    record = calendar.get(service)
    return bool(record and record[0] <= day <= record[1] and record[2][day.weekday()])


def build_snapshot(raw: bytes, today: date | None = None,
                   now: datetime | None = None) -> tuple[dict, dict[str, str]]:
    if not isinstance(raw, (bytes, bytearray)) or not raw or len(raw) > MAX_ZIP_BYTES:
        raise ValueError("Missing or oversized official BKK GTFS ZIP")
    if not zipfile.is_zipfile(io.BytesIO(raw)):
        raise ValueError("Invalid BKK GTFS ZIP")
    local_today = today or datetime.now(LOCAL).date()
    stamp = now or datetime.now(timezone.utc)
    if stamp.tzinfo is None:
        raise ValueError("Snapshot timestamp must be timezone-aware")
    service_days = [local_today + timedelta(days=offset)
                    for offset in range(-DAYS_BEFORE, DAYS_AFTER + 1)]
    day_names = [d.isoformat() for d in service_days]

    with zipfile.ZipFile(io.BytesIO(raw)) as zf:
        entries = zf.infolist()
        if len(entries) > 150 or sum(entry.file_size for entry in entries) > MAX_EXPANDED_BYTES:
            raise ValueError("Suspicious or oversized expanded BKK GTFS archive")
        names = {entry.filename.split("/")[-1].lower() for entry in entries}
        if not {"routes.txt", "trips.txt", "stop_times.txt", "stops.txt"}.issubset(names):
            raise ValueError("Missing mandatory BKK GTFS tables")

        route_map: dict[str, dict] = {}
        for row in rows(zf, "routes.txt"):
            route_id = (row.get("route_id") or "").strip()
            short_name = (row.get("route_short_name") or "").strip().upper()
            if (not route_id or not ROUTE_ID.fullmatch(route_id) or
                    not short_name or len(short_name) > 16 or short_name in NON_ROUTABLE):
                continue
            route_map[route_id] = {"shortName": short_name, "mode": route_mode(row)}
        if len(route_map) < 100 or len(route_map) > MAX_ROUTES:
            raise ValueError(f"Unexpected full BKK route coverage: {len(route_map)} route IDs")
        if not {"260", "17", "19"}.issubset({r["shortName"] for r in route_map.values()}):
            raise ValueError("Required baseline BKK lines are missing")

        calendar: dict[str, tuple] = {}
        for row in rows(zf, "calendar.txt", required=False) or ():
            service = (row.get("service_id") or "").strip()
            begin, end = gtfs_date(row.get("start_date")), gtfs_date(row.get("end_date"))
            if service and begin and end:
                weekdays = [row.get(key) == "1" for key in
                            ("monday", "tuesday", "wednesday", "thursday",
                             "friday", "saturday", "sunday")]
                calendar[service] = (begin, end, weekdays)

        exceptions: dict[str, dict[date, bool]] = defaultdict(dict)
        for row in rows(zf, "calendar_dates.txt", required=False) or ():
            service = (row.get("service_id") or "").strip()
            day = gtfs_date(row.get("date"))
            kind = (row.get("exception_type") or "").strip()
            if service and day in service_days and kind in ("1", "2"):
                exceptions[service][day] = kind == "1"
        if not calendar and not exceptions:
            raise ValueError("BKK GTFS has no usable calendar/calendar_dates data")

        trip_meta: dict[str, tuple[str, list[date]]] = {}
        for row in rows(zf, "trips.txt"):
            route_id = (row.get("route_id") or "").strip()
            if route_id not in route_map:
                continue
            service = (row.get("service_id") or "").strip()
            active_days = [day for day in service_days
                           if active_service(service, day, calendar, exceptions)]
            trip_id = (row.get("trip_id") or "").strip()
            if active_days and trip_id and len(trip_id) <= 120:
                if trip_id in trip_meta:
                    raise ValueError("Duplicate GTFS trip_id")
                trip_meta[trip_id] = (route_id, active_days)
        if not trip_meta:
            raise ValueError("No active scheduled BKK trips in the publication window")
        if len(trip_meta) > MAX_TRIPS:
            raise ValueError(f"Too many active BKK trips: {len(trip_meta)}")

        events_by_trip: dict[str, list[tuple[int, str, int, int, int, int]]] = defaultdict(list)
        selected_rows = 0
        for row in rows(zf, "stop_times.txt"):
            trip_id = (row.get("trip_id") or "").strip()
            if trip_id not in trip_meta:
                continue
            stop_id = (row.get("stop_id") or "").strip()
            arrival = gtfs_minute(row.get("arrival_time"))
            departure = gtfs_minute(row.get("departure_time"))
            if arrival is None and departure is not None:
                arrival = departure
            if departure is None and arrival is not None:
                departure = arrival
            if not stop_id or arrival is None or departure is None or arrival > departure:
                continue
            try:
                sequence = int(row.get("stop_sequence") or 0)
            except ValueError:
                continue
            if sequence <= 0:
                continue
            pickup_type = gtfs_stop_rule(row.get("pickup_type"))
            dropoff_type = gtfs_stop_rule(row.get("drop_off_type"))
            events_by_trip[trip_id].append((sequence, stop_id, arrival, departure, pickup_type, dropoff_type))
            selected_rows += 1
        if selected_rows < 100:
            raise ValueError("BKK timetable unexpectedly sparse")

        route_day_trips: dict[tuple[str, str], list] = defaultdict(list)
        stop_ids = set()
        for trip_id, (route_id, active_days) in trip_meta.items():
            events = sorted(events_by_trip.get(trip_id, ()), key=lambda item: item[0])
            if len(events) < 2:
                continue
            previous = -1
            clean = []
            for sequence, stop_id, arrival, departure, pickup_type, dropoff_type in events:
                if arrival < previous or departure < arrival:
                    clean = []
                    break
                previous = departure
                clean.append((stop_id, arrival, departure, pickup_type, dropoff_type))
                stop_ids.add(stop_id)
            if len(clean) < 2:
                continue
            for service_day in active_days:
                midnight = datetime.combine(service_day, time(0, 0), tzinfo=LOCAL)
                record = []
                for stop_id, arrival, departure, pickup_type, dropoff_type in clean:
                    arrival_epoch = int((midnight + timedelta(minutes=arrival)).timestamp() // 60)
                    departure_epoch = int((midnight + timedelta(minutes=departure)).timestamp() // 60)
                    record.append([stop_id, arrival_epoch, departure_epoch, pickup_type, dropoff_type])
                route_day_trips[(route_id, service_day.isoformat())].append([trip_id, record])

        if len(stop_ids) < 100:
            raise ValueError("BKK timetable stop coverage unexpectedly sparse")
        available_stops = {
            (row.get("stop_id") or "").strip()
            for row in rows(zf, "stops.txt")
            if (row.get("stop_id") or "").strip()
        }
        if not stop_ids.issubset(available_stops):
            raise ValueError("BKK timetable references missing GTFS stops")

    shard_files: dict[str, str] = {}
    manifest_routes: dict[str, dict] = {
        route_id: {"shortName": meta["shortName"], "mode": meta["mode"], "shards": {}}
        for route_id, meta in route_map.items()
    }
    total_bytes = 0
    total_trip_instances = 0
    total_retained_rows = 0

    for (route_id, service_date), trips in sorted(route_day_trips.items()):
        meta = route_map[route_id]
        trips.sort(key=lambda item: (item[1][0][1], item[0]))
        shard = {
            "schemaVersion": 1,
            "source": SOURCE,
            "feedType": FEED_TYPE,
            "serviceDate": service_date,
            "routeId": route_id,
            "shortName": meta["shortName"],
            "mode": meta["mode"],
            "trips": trips,
        }
        serialized = json.dumps(shard, ensure_ascii=False, separators=(",", ":")) + "\n"
        encoded = serialized.encode("utf-8")
        size = len(encoded)
        if size > MAX_SHARD_BYTES:
            raise ValueError(f"Route/day shard too large: {route_id} {service_date} {size} bytes")
        total_bytes += size
        if total_bytes > MAX_TOTAL_BYTES:
            raise ValueError(f"Complete BKK timetable exceeds safe publication budget: {total_bytes} bytes")
        trip_count = len(trips)
        row_count = sum(len(item[1]) for item in trips)
        total_trip_instances += trip_count
        total_retained_rows += row_count
        route_hash = hashlib.sha256(route_id.encode("utf-8")).hexdigest()
        relative_path = f"days/{service_date}/r-{route_hash}.json"
        digest = hashlib.sha256(encoded).hexdigest()
        shard_files[relative_path] = serialized
        manifest_routes[route_id]["shards"][service_date] = {
            "path": relative_path,
            "sha256": digest,
            "bytes": size,
            "tripCount": trip_count,
            "stopTimeRows": row_count,
        }

    if total_trip_instances < 1000 or total_retained_rows < 10000:
        raise ValueError("Complete BKK timetable failed minimum coverage checks")
    baseline = {"260", "17", "19"}
    active_names = {
        meta["shortName"] for route_id, meta in route_map.items()
        if manifest_routes[route_id]["shards"]
    }
    if not baseline.issubset(active_names):
        raise ValueError("At least one baseline BKK line has no scheduled service in the window")

    manifest = {
        "schemaVersion": 1,
        "source": SOURCE,
        "feedType": "BKK GTFS route/day manifest - planned departures, NOT realtime",
        "generatedAt": stamp.astimezone(timezone.utc).isoformat(timespec="seconds"),
        "timezone": "Europe/Budapest",
        "days": day_names,
        "routeCount": len(route_map),
        "tripCount": total_trip_instances,
        "stopTimeRows": total_retained_rows,
        "bytes": total_bytes,
        "routes": manifest_routes,
    }
    return manifest, shard_files


def save_snapshot(raw: bytes, output_dir: Path = OUTPUT_DIR,
                  today: date | None = None, now: datetime | None = None) -> dict:
    manifest, shards = build_snapshot(raw, today=today, now=now)
    output_dir = Path(output_dir)
    output_dir.parent.mkdir(parents=True, exist_ok=True)
    temp_dir = Path(tempfile.mkdtemp(prefix=output_dir.name + ".tmp-", dir=output_dir.parent))
    backup_dir = output_dir.with_name(output_dir.name + ".previous")
    try:
        for relative, content in shards.items():
            destination = temp_dir / relative
            destination.parent.mkdir(parents=True, exist_ok=True)
            destination.write_text(content, encoding="utf-8", newline="\n")
        manifest_text = json.dumps(manifest, ensure_ascii=False, separators=(",", ":")) + "\n"
        (temp_dir / "manifest.json").write_text(manifest_text, encoding="utf-8", newline="\n")
        if backup_dir.exists():
            shutil.rmtree(backup_dir)
        if output_dir.exists():
            os.replace(output_dir, backup_dir)
        os.replace(temp_dir, output_dir)
        if backup_dir.exists():
            shutil.rmtree(backup_dir)
    except Exception:
        if not output_dir.exists() and backup_dir.exists():
            os.replace(backup_dir, output_dir)
        raise
    finally:
        if temp_dir.exists():
            shutil.rmtree(temp_dir, ignore_errors=True)
    print(
        "v1172 complete BKK timetable:",
        manifest["routeCount"], "GTFS route IDs;",
        manifest["tripCount"], "scheduled trip instances;",
        manifest["stopTimeRows"], "stop-time rows;",
        manifest["bytes"], "shard bytes;",
        len(shards), "route/day shards;",
        manifest["days"],
    )
    return manifest


if __name__ == "__main__":
    raise SystemExit("Import save_snapshot(raw) from build-bkk-routes-v790.py; no second GTFS download.")
