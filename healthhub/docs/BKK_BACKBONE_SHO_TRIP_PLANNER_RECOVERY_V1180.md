# BKK Backbone + SHO Trip Planner Recovery · v1180

## Purpose

Restore the normal Budapest public-transport route planner inside HealthHub / SHO using the complete official BKK GTFS network and planned timetable. Preserve the existing planner UI, origin/destination search, time controls, route cards, map preview, and vertical Trip Plan Flow.

This work is a repair and completion of the existing BKK Backbone + SHO Trip Planner. It is not a new Smart Match implementation.

## Explicit architecture boundary

### BKK Backbone
- Official BKK GTFS route IDs, modes, directed stop patterns, stop IDs and coordinates.
- Full planned stop-time coverage split into route/service-day shards.
- Calendar exceptions, overnight GTFS service times, pickup and drop-off restrictions.
- Manifest, byte-count and SHA-256 verification.
- Planned timetable only. It is not live vehicle position or live delay data.

### SHO Trip Planner
- Consumes the BKK Backbone.
- Keeps the existing origin/destination and GPS entry points.
- Finds direct and transfer route candidates.
- Verifies each leg against exact GTFS route IDs, stop IDs and service-day departures.
- Supports depart-now, depart-at and arrive-by.
- Shows only a selectable journey when every leg has a valid timetable match.
- Preserves the existing route cards, map preview and Trip Plan Flow.

### Smart Match
- Separate product and separate runtime responsibility.
- Its dedicated `smart-260-connect/**` implementation and `guardian-smart-match*` modules are outside this change.
- Smart Match continues to use its own matching code and state. It does not call the SHO router/network modules, and the SHO planner does not call Smart Match modules.
- The official GTFS ZIP may be the common upstream data source, but the new route/day shard loader is consumed only by SHO Trip Planner. The legacy `bkk-timetable-v859.json` contract is preserved for existing separate consumers.
- No Smart Match algorithm, live-data bridge, vehicle matching, route template, alert, profile state or UI file is modified by this recovery.
- The Smart Match developer lab is also intentionally left unchanged.

## Data and safety rules

- BKK GTFS is the source of truth for planned route and stop-time data.
- GTFS `route_id` is carried from the network into timetable matching. A public line number alone is not sufficient when the mapping is ambiguous.
- All distinct directed stop patterns are retained; one representative trip must not silently erase branches.
- A shard is accepted only when its route ID, service date, line name, mode, byte count, trip count, stop-time count and SHA-256 digest match the manifest.
- GTFS pickup/drop-off restrictions are honored.
- A transfer has a minimum three-minute interchange allowance. Straight-line distance is still an estimate, not pedestrian navigation.
- Missing, stale, ambiguous or corrupt timetable data fails closed. The planner must not invent a departure or enable a timed journey without exact evidence.
- Planned GTFS times must never be labelled as real-time vehicle positions or delay predictions.

## Acceptance criteria

1. Official BKK network build retains all routable GTFS route IDs and distinct directed stop patterns.
2. Official timetable build produces the five-day route/day snapshot and passes manifest/shard integrity checks.
3. The SHO planner can find direct and transfer journeys across the full network.
4. Every displayed scheduled journey matches exact GTFS route IDs and boarding/alighting stop IDs for every leg.
5. Depart-now, depart-at and arrive-by return feasible connections; failed early transfer choices do not prevent backtracking to a later feasible trip.
6. Static-only candidates remain clearly marked and cannot be started as verified journeys.
7. Existing BKK planner UI and Trip Plan Flow remain in place.
8. Smart Match files and behavior remain unchanged.
9. No local PC or phone installation, command, or configuration change is part of this deployment.

## Release sequence

- Run Python and JavaScript regression tests.
- Dry-run the official BKK GTFS archive and verify every generated shard.
- Review the PR diff and confirm the Smart Match boundary.
- Merge only after CI passes.
- Let the existing main-branch BKK snapshot workflow publish the generated network and timetable data.
- Validate on the live mobile planner before declaring completion.
