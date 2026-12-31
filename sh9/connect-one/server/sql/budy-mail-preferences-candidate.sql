-- Independent Budy preferences, not regular Mail Notification enrollment.
BEGIN;
CREATE TABLE IF NOT EXISTS sho_connect_one_private.budy_mail_preferences (
 owner_id text NOT NULL,
 profile text NOT NULL CHECK(profile IN ('z','m')),
 enabled boolean NOT NULL DEFAULT false,
 sound boolean NOT NULL DEFAULT true,
 account_ids uuid[] NOT NULL DEFAULT '{}' CHECK(cardinality(account_ids)<=100),
 PRIMARY KEY(owner_id,profile)
);
ALTER TABLE sho_connect_one_private.budy_mail_preferences ENABLE ROW LEVEL SECURITY;
ALTER TABLE sho_connect_one_private.budy_mail_preferences FORCE ROW LEVEL SECURITY;
REVOKE ALL ON sho_connect_one_private.budy_mail_preferences FROM PUBLIC;
DO $acl$
DECLARE role_name text;
BEGIN
 FOREACH role_name IN ARRAY ARRAY['anon','authenticated','service_role'] LOOP
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname=role_name) THEN
   EXECUTE format('REVOKE ALL ON sho_connect_one_private.budy_mail_preferences FROM %I',role_name);
  END IF;
 END LOOP;
END $acl$;
GRANT SELECT,INSERT,UPDATE ON sho_connect_one_private.budy_mail_preferences TO sho_connect_one_broker;
DROP POLICY IF EXISTS broker_budy_mail_preferences ON sho_connect_one_private.budy_mail_preferences;
CREATE POLICY broker_budy_mail_preferences ON sho_connect_one_private.budy_mail_preferences
 FOR ALL TO sho_connect_one_broker USING(true) WITH CHECK(true);
COMMIT;
