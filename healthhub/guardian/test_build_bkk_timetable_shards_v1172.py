"""Synthetic tests for the full, route-ID-safe BKK timetable shard builder."""
from __future__ import annotations

import datetime as dt
import hashlib
import importlib.util
import io
import json
import tempfile
import unittest
import zipfile
from pathlib import Path
from zoneinfo import ZoneInfo

HERE = Path(__file__).resolve().parent
MODULE = HERE / "build-bkk-timetable-shards-v1172.py"
spec = importlib.util.spec_from_file_location("bkk_shards_v1172", MODULE)
builder = importlib.util.module_from_spec(spec)
spec.loader.exec_module(builder)


def fixture(missing_stop: bool = False) -> bytes:
    route_rows = [
        ["R260", "260", "3"], ["R17", "17", "0"], ["R17BUS", "17", "3"],
        ["R19", "19", "0"], ["R218", "218", "3"], ["R923", "923", "3"],
        ["R934", "934", "3"], ["R917", "917", "3"], ["R960", "960", "3"],
    ]
    route_rows.extend([[f"REXTRA{i}", f"X{i}", "3"] for i in range(100)])
    routes = [["route_id", "route_short_name", "route_type"], *route_rows]
    trips = [["route_id", "service_id", "trip_id", "trip_headsign"]]
    stop_times = [["trip_id", "arrival_time", "departure_time", "stop_id", "stop_sequence", "pickup_type", "drop_off_type"]]
    stops = [["stop_id", "stop_name", "stop_lat", "stop_lon"]]
    stop_index = 0
    for route_id, short_name, _mode in route_rows:
        for index in range(13):
            trip_id = f"T_{route_id}_{index}"
            trips.append([route_id, "daily", trip_id, f"{short_name} cél"])
            first, second = f"S{stop_index}A", f"S{stop_index}B"
            stop_index += 1
            if route_id == "R260" and index == 0:
                first_time, second_time = "23:50:00", "25:10:00"
            else:
                minute = 5 + index
                first_time = f"08:{minute:02d}:00"
                second_time = f"08:{minute + 10:02d}:00"
            pickup_first = "1" if route_id == "R260" and index == 1 else "0"
            dropoff_second = "1" if route_id == "R260" and index == 2 else "0"
            stop_times.append([trip_id, first_time, first_time, first, "1", pickup_first, "0"])
            stop_times.append([trip_id, second_time, second_time,
                               "MISSING" if missing_stop and route_id == "R260" and index == 0 else second,
                               "2", "0", dropoff_second])
            stops.append([first, f"Induló {stop_index}", "47.510000", "19.041000"])
            stops.append([second, f"Érkező {stop_index}", "47.520000", "19.051000"])
    docs = {
        "routes.txt": routes,
        "trips.txt": trips,
        "stop_times.txt": stop_times,
        "stops.txt": stops,
    }
    out = io.BytesIO()
    with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as zf:
        for name, rows in docs.items():
            text = io.StringIO()
            import csv
            writer = csv.writer(text)
            writer.writerows(rows)
            zf.writestr(name, text.getvalue())
        zf.writestr(
            "calendar.txt",
            "service_id,monday,tuesday,wednesday,thursday,friday,saturday,sunday,start_date,end_date\n"
            "daily,1,1,1,1,1,1,1,20261201,20261231\n",
        )
        zf.writestr(
            "calendar_dates.txt",
            "service_id,date,exception_type\ndaily,20261206,2\n",
        )
    return out.getvalue()


class BkkTimetableShardTests(unittest.TestCase):
    def setUp(self):
        self.today = dt.date(2026, 12, 5)
        self.now = dt.datetime(2026, 12, 5, 12, 0, tzinfo=dt.timezone.utc)

    def test_builds_full_route_id_safe_shards_for_all_routable_lines(self):
        manifest, shards = builder.build_snapshot(fixture(), self.today, self.now)
        self.assertEqual(manifest["source"], "BKK Zrt., CC BY 4.0")
        self.assertEqual(manifest["routeCount"], 107)
        self.assertEqual(manifest["days"], [
            "2026-12-04", "2026-12-05", "2026-12-06", "2026-12-07", "2026-12-08"
        ])
        self.assertNotIn("R917", manifest["routes"])
        self.assertNotIn("R960", manifest["routes"])
        self.assertIn("R260", manifest["routes"])
        self.assertIn("R17", manifest["routes"])
        self.assertIn("R17BUS", manifest["routes"])
        self.assertEqual(manifest["routes"]["R17"]["mode"], "tram")
        self.assertEqual(manifest["routes"]["R17BUS"]["mode"], "bus")
        self.assertEqual(manifest["tripCount"], 107 * 13 * 4)
        self.assertEqual(manifest["stopTimeRows"], manifest["tripCount"] * 2)
        self.assertGreater(len(shards), 100)
        self.assertLessEqual(manifest["bytes"], builder.MAX_TOTAL_BYTES)
        for route_id, meta in manifest["routes"].items():
            for day, shard_meta in meta["shards"].items():
                content = shards[shard_meta["path"]].encode("utf-8")
                self.assertEqual(len(content), shard_meta["bytes"])
                self.assertEqual(hashlib.sha256(content).hexdigest(), shard_meta["sha256"])
                shard = json.loads(content)
                self.assertEqual(shard["routeId"], route_id)
                self.assertEqual(shard["serviceDate"], day)
                self.assertEqual(shard["mode"], meta["mode"])
                self.assertEqual(len(shard["trips"]), shard_meta["tripCount"])
        self.assertNotIn("2026-12-06", manifest["routes"]["R260"]["shards"],
                         "calendar_dates removal must override weekday calendar")

    def test_gtfs_overnight_times_roll_into_the_next_local_day(self):
        manifest, shards = builder.build_snapshot(fixture(), self.today, self.now)
        meta = manifest["routes"]["R260"]["shards"]["2026-12-05"]
        shard = json.loads(shards[meta["path"]])
        trip = next(item for item in shard["trips"] if item[0] == "T_R260_0")
        arrival = dt.datetime.fromtimestamp(
            trip[1][1][1] * 60, tz=dt.timezone.utc
        ).astimezone(ZoneInfo("Europe/Budapest"))
        self.assertEqual(arrival.date(), dt.date(2026, 12, 6))
        self.assertEqual((arrival.hour, arrival.minute), (1, 10))

    def test_pickup_and_dropoff_restrictions_are_preserved(self):
        manifest, shards = builder.build_snapshot(fixture(), self.today, self.now)
        meta = manifest["routes"]["R260"]["shards"]["2026-12-05"]
        shard = json.loads(shards[meta["path"]])
        pickup_restricted = next(item for item in shard["trips"] if item[0] == "T_R260_1")
        dropoff_restricted = next(item for item in shard["trips"] if item[0] == "T_R260_2")
        self.assertEqual(pickup_restricted[1][0][3], 1)
        self.assertEqual(dropoff_restricted[1][1][4], 1)

    def test_missing_referenced_stop_fails_closed(self):
        with self.assertRaisesRegex(ValueError, "missing GTFS stops"):
            builder.build_snapshot(fixture(missing_stop=True), self.today, self.now)

    def test_atomic_save_publishes_manifest_and_verified_shards(self):
        with tempfile.TemporaryDirectory() as temp:
            output = Path(temp) / "snapshot"
            manifest = builder.save_snapshot(fixture(), output, self.today, self.now)
            saved = json.loads((output / "manifest.json").read_text(encoding="utf-8"))
            self.assertEqual(saved["sha256"] if "sha256" in saved else saved["routeCount"],
                             manifest["routeCount"])
            for meta in saved["routes"].values():
                for shard in meta["shards"].values():
                    self.assertTrue((output / shard["path"]).is_file())

    def test_invalid_archive_is_rejected(self):
        with self.assertRaises(ValueError):
            builder.build_snapshot(b"not a zip archive", self.today, self.now)


if __name__ == "__main__":
    unittest.main()
