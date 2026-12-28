-- Oracle private Connect One candidate; not a deployed migration.
BEGIN;
CREATE TABLE IF NOT EXISTS sho_connect_one_private.departure_plans (
 plan_id uuid PRIMARY KEY,
 owner_id text NOT NULL,
 profile text NOT NULL CHECK(profile IN ('m','z')),
 provider text NOT NULL CHECK(provider IN ('gmail','outlook','m365')),
 connection_id uuid NOT NULL REFERENCES sho_connect_one_private.connections(connection_id) ON DELETE CASCADE,
 device_id uuid NOT NULL,
 session_id uuid NOT NULL,
 event_key text NOT NULL CHECK(event_key ~ '^[0-9a-f]{64}$'),
 event_start bigint NOT NULL CHECK(event_start > 0),
 plan jsonb NOT NULL CHECK(jsonb_typeof(plan)='object'),
 revision integer NOT NULL CHECK(revision>=0),
 state text NOT NULL CHECK(state IN ('pending','claimed','cancelled','expired')),
 updated_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 UNIQUE(owner_id,profile,provider,connection_id,device_id,event_key)
);
CREATE INDEX IF NOT EXISTS departure_pending_idx ON sho_connect_one_private.departure_plans(state,event_start);
CREATE TABLE IF NOT EXISTS sho_connect_one_private.departure_receipts (
 event_key text PRIMARY KEY CHECK(event_key ~ '^[0-9a-f]{64}$'),
 created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE TABLE IF NOT EXISTS sho_connect_one_private.departure_probe_budget (
 utc_day date PRIMARY KEY,
 used integer NOT NULL CHECK(used BETWEEN 0 AND 24)
);
ALTER TABLE sho_connect_one_private.departure_plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE sho_connect_one_private.departure_plans FORCE ROW LEVEL SECURITY;
ALTER TABLE sho_connect_one_private.departure_receipts ENABLE ROW LEVEL SECURITY;
ALTER TABLE sho_connect_one_private.departure_receipts FORCE ROW LEVEL SECURITY;
ALTER TABLE sho_connect_one_private.departure_probe_budget ENABLE ROW LEVEL SECURITY;
ALTER TABLE sho_connect_one_private.departure_probe_budget FORCE ROW LEVEL SECURITY;
REVOKE ALL ON sho_connect_one_private.departure_plans,sho_connect_one_private.departure_receipts,sho_connect_one_private.departure_probe_budget FROM PUBLIC;
DO $acl$
DECLARE role_name text;
BEGIN
 FOREACH role_name IN ARRAY ARRAY['anon','authenticated','service_role'] LOOP
  IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname=role_name) THEN
   EXECUTE format('REVOKE ALL ON sho_connect_one_private.departure_plans,sho_connect_one_private.departure_receipts,sho_connect_one_private.departure_probe_budget FROM %I',role_name);
  END IF;
 END LOOP;
END $acl$;
GRANT SELECT,INSERT,UPDATE,DELETE ON sho_connect_one_private.departure_plans,sho_connect_one_private.departure_receipts,sho_connect_one_private.departure_probe_budget TO sho_connect_one_broker;
DROP POLICY IF EXISTS broker_departure_plans ON sho_connect_one_private.departure_plans;
CREATE POLICY broker_departure_plans ON sho_connect_one_private.departure_plans FOR ALL TO sho_connect_one_broker USING(true) WITH CHECK(true);
DROP POLICY IF EXISTS broker_departure_receipts ON sho_connect_one_private.departure_receipts;
CREATE POLICY broker_departure_receipts ON sho_connect_one_private.departure_receipts FOR ALL TO sho_connect_one_broker USING(true) WITH CHECK(true);
DROP POLICY IF EXISTS broker_departure_budget ON sho_connect_one_private.departure_probe_budget;
CREATE POLICY broker_departure_budget ON sho_connect_one_private.departure_probe_budget FOR ALL TO sho_connect_one_broker USING(true) WITH CHECK(true);
COMMIT;
