-- Private mail notification delivery state; no provider credentials or content.
BEGIN;
CREATE TABLE IF NOT EXISTS sho_connect_one_private.mail_notification_state (
 owner_id text NOT NULL CHECK (length(owner_id) BETWEEN 1 AND 512),
 profile text NOT NULL CHECK (profile IN ('z','m')),
 provider text NOT NULL CHECK (provider IN ('gmail','outlook','m365')),
 connection_id uuid NOT NULL REFERENCES sho_connect_one_private.connections(connection_id) ON DELETE CASCADE,
 device_id uuid NOT NULL,
 session_id uuid NOT NULL,
 cursor text CHECK (cursor IS NULL OR length(cursor) BETWEEN 1 AND 16000),
 enabled boolean NOT NULL DEFAULT true,
 updated_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(owner_id,profile,provider,connection_id,device_id)
);
CREATE TABLE IF NOT EXISTS sho_connect_one_private.mail_notification_receipts (
 owner_id text NOT NULL,
 profile text NOT NULL,
 provider text NOT NULL,
 connection_id uuid NOT NULL,
 device_id uuid NOT NULL,
 event_key text NOT NULL CHECK (event_key ~ '^[0-9a-f]{64}$'),
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(owner_id,profile,provider,connection_id,device_id,event_key),
 FOREIGN KEY(owner_id,profile,provider,connection_id,device_id)
 REFERENCES sho_connect_one_private.mail_notification_state(owner_id,profile,provider,connection_id,device_id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS mail_notification_receipts_age ON sho_connect_one_private.mail_notification_receipts(created_at);
ALTER TABLE sho_connect_one_private.mail_notification_state ENABLE ROW LEVEL SECURITY;
ALTER TABLE sho_connect_one_private.mail_notification_state FORCE ROW LEVEL SECURITY;
ALTER TABLE sho_connect_one_private.mail_notification_receipts ENABLE ROW LEVEL SECURITY;
ALTER TABLE sho_connect_one_private.mail_notification_receipts FORCE ROW LEVEL SECURITY;
REVOKE ALL ON sho_connect_one_private.mail_notification_state,sho_connect_one_private.mail_notification_receipts FROM PUBLIC;
DO $acl$
DECLARE role_name text;
BEGIN
 FOREACH role_name IN ARRAY ARRAY['anon','authenticated','service_role'] LOOP
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname=role_name) THEN
   EXECUTE format('REVOKE ALL ON sho_connect_one_private.mail_notification_state,sho_connect_one_private.mail_notification_receipts FROM %I',role_name);
  END IF;
 END LOOP;
END $acl$;
GRANT SELECT,INSERT,UPDATE ON sho_connect_one_private.mail_notification_state TO sho_connect_one_broker;
GRANT SELECT,INSERT,DELETE ON sho_connect_one_private.mail_notification_receipts TO sho_connect_one_broker;
DROP POLICY IF EXISTS broker_mail_notification_state ON sho_connect_one_private.mail_notification_state;
CREATE POLICY broker_mail_notification_state ON sho_connect_one_private.mail_notification_state
 FOR ALL TO sho_connect_one_broker USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS broker_mail_notification_receipts ON sho_connect_one_private.mail_notification_receipts;
CREATE POLICY broker_mail_notification_receipts ON sho_connect_one_private.mail_notification_receipts
 FOR ALL TO sho_connect_one_broker USING (true) WITH CHECK (true);
COMMIT;
