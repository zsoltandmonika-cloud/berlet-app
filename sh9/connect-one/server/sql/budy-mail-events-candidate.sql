-- Budy exact-message lookup candidate. Review and test in disposable DB first.
BEGIN;
CREATE TABLE IF NOT EXISTS sho_connect_one_private.mail_notification_events (
 event_id uuid PRIMARY KEY,
 owner_id text NOT NULL,
 profile text NOT NULL CHECK(profile IN ('z','m')),
 provider text NOT NULL CHECK(provider IN ('gmail','outlook','m365')),
 connection_id uuid NOT NULL,
 device_id uuid NOT NULL,
 session_id uuid NOT NULL,
 item_id text NOT NULL CHECK(length(item_id) BETWEEN 1 AND 512),
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 FOREIGN KEY(owner_id,profile,provider,connection_id,device_id)
 REFERENCES sho_connect_one_private.mail_notification_state(owner_id,profile,provider,connection_id,device_id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS mail_notification_events_age ON sho_connect_one_private.mail_notification_events(created_at);
ALTER TABLE sho_connect_one_private.mail_notification_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE sho_connect_one_private.mail_notification_events FORCE ROW LEVEL SECURITY;
REVOKE ALL ON sho_connect_one_private.mail_notification_events FROM PUBLIC;
DO $acl$
DECLARE role_name text;
BEGIN
 FOREACH role_name IN ARRAY ARRAY['anon','authenticated','service_role'] LOOP
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname=role_name) THEN
   EXECUTE format('REVOKE ALL ON sho_connect_one_private.mail_notification_events FROM %I',role_name);
  END IF;
 END LOOP;
END $acl$;
GRANT SELECT,INSERT,DELETE ON sho_connect_one_private.mail_notification_events TO sho_connect_one_broker;
DROP POLICY IF EXISTS broker_mail_notification_events ON sho_connect_one_private.mail_notification_events;
CREATE POLICY broker_mail_notification_events ON sho_connect_one_private.mail_notification_events
 FOR ALL TO sho_connect_one_broker USING (true) WITH CHECK (true);
COMMIT;
