-- Private, opt-in native push pairing; distinct from the read-only widget lease.
BEGIN;
CREATE TABLE IF NOT EXISTS sho_connect_one_private.budy_native_pairings (
 code_hash text PRIMARY KEY CHECK(code_hash ~ '^[0-9a-f]{64}$'),
 owner_id uuid NOT NULL,
 session_id uuid NOT NULL,
 profile text NOT NULL CHECK(profile IN ('z','m')),
 device_id uuid NOT NULL,
 expires_at timestamptz NOT NULL,
 UNIQUE(owner_id,profile,device_id)
);
CREATE TABLE IF NOT EXISTS sho_connect_one_private.budy_native_devices (
 owner_id uuid NOT NULL,
 session_id uuid NOT NULL,
 profile text NOT NULL CHECK(profile IN ('z','m')),
 device_id uuid NOT NULL,
 key_hash text NOT NULL UNIQUE CHECK(key_hash ~ '^[0-9a-f]{64}$'),
 fcm_token text NOT NULL UNIQUE CHECK(length(fcm_token) BETWEEN 32 AND 4096),
 expires_at timestamptz NOT NULL,
 tested_at timestamptz,
 test_id uuid UNIQUE,
 test_expires_at timestamptz,
 enabled boolean NOT NULL DEFAULT false,
 PRIMARY KEY(owner_id,profile,device_id),
 CHECK(NOT enabled OR tested_at IS NOT NULL),
 CHECK((test_id IS NULL)=(test_expires_at IS NULL))
);
ALTER TABLE sho_connect_one_private.budy_native_pairings ENABLE ROW LEVEL SECURITY;
ALTER TABLE sho_connect_one_private.budy_native_pairings FORCE ROW LEVEL SECURITY;
ALTER TABLE sho_connect_one_private.budy_native_devices ENABLE ROW LEVEL SECURITY;
ALTER TABLE sho_connect_one_private.budy_native_devices FORCE ROW LEVEL SECURITY;
REVOKE ALL ON sho_connect_one_private.budy_native_pairings,sho_connect_one_private.budy_native_devices FROM PUBLIC;
DO $acl$
DECLARE role_name text;
BEGIN
 FOREACH role_name IN ARRAY ARRAY['anon','authenticated','service_role'] LOOP
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname=role_name) THEN
   EXECUTE format('REVOKE ALL ON sho_connect_one_private.budy_native_pairings,sho_connect_one_private.budy_native_devices FROM %I',role_name);
  END IF;
 END LOOP;
END $acl$;
GRANT SELECT,INSERT,UPDATE,DELETE ON sho_connect_one_private.budy_native_pairings,sho_connect_one_private.budy_native_devices TO sho_connect_one_broker;
DROP POLICY IF EXISTS broker_budy_native_pairings ON sho_connect_one_private.budy_native_pairings;
CREATE POLICY broker_budy_native_pairings ON sho_connect_one_private.budy_native_pairings FOR ALL TO sho_connect_one_broker USING(true) WITH CHECK(true);
DROP POLICY IF EXISTS broker_budy_native_devices ON sho_connect_one_private.budy_native_devices;
CREATE POLICY broker_budy_native_devices ON sho_connect_one_private.budy_native_devices FOR ALL TO sho_connect_one_broker USING(true) WITH CHECK(true);
COMMIT;
