-- Additive private profile settings; no messages or provider grants stored here.
BEGIN;
CREATE TABLE IF NOT EXISTS sho_connect_one_private.smart_folders (
 owner_id text NOT NULL CHECK (length(owner_id) BETWEEN 1 AND 512),
 profile text NOT NULL CHECK (profile IN ('z','m')),
 rules jsonb NOT NULL CHECK (jsonb_typeof(rules)='array' AND jsonb_array_length(rules)<=20),
 PRIMARY KEY(owner_id,profile)
);
ALTER TABLE sho_connect_one_private.smart_folders ENABLE ROW LEVEL SECURITY;
ALTER TABLE sho_connect_one_private.smart_folders FORCE ROW LEVEL SECURITY;
REVOKE ALL ON sho_connect_one_private.smart_folders FROM PUBLIC;
DO $acl$
DECLARE role_name text;
BEGIN
 FOREACH role_name IN ARRAY ARRAY['anon','authenticated','service_role'] LOOP
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname=role_name) THEN
   EXECUTE format('REVOKE ALL ON sho_connect_one_private.smart_folders FROM %I',role_name);
  END IF;
 END LOOP;
END $acl$;
GRANT SELECT,INSERT,UPDATE ON sho_connect_one_private.smart_folders TO sho_connect_one_broker;
DROP POLICY IF EXISTS broker_smart_folders ON sho_connect_one_private.smart_folders;
CREATE POLICY broker_smart_folders ON sho_connect_one_private.smart_folders
 FOR ALL TO sho_connect_one_broker USING (true) WITH CHECK (true);
COMMIT;
