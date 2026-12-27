-- Consolidated additive migration; existing v14 schema must already exist.
-- Run via authorized hosted DB administrator, never with the Oracle runtime role.
BEGIN;
SET LOCAL lock_timeout='5s';
SET LOCAL statement_timeout='60s';

-- account-preferences
-- Additive, reviewable upgrade for the existing private Connect One schema.
-- Run only through the authorized database administrator, after staging QA.
-- No token changes, no public API grants; existing connection RLS remains enforced.

ALTER TABLE sho_connect_one_private.connections
 ADD COLUMN IF NOT EXISTS display_name text NOT NULL DEFAULT '' CHECK (length(display_name)<=80),
 ADD COLUMN IF NOT EXISTS display_color text NOT NULL DEFAULT '' CHECK (display_color='' OR display_color ~ '^#[0-9a-f]{6}$'),
 ADD COLUMN IF NOT EXISTS mail_signature text NOT NULL DEFAULT '' CHECK (length(mail_signature)<=2000);



-- smart-folders
-- Additive private profile settings; no messages or provider grants stored here.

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



-- mail-notification-preferences
-- Additive, private connection settings. No changes to shared push tables or credentials.

ALTER TABLE sho_connect_one_private.connections
 ADD COLUMN IF NOT EXISTS mail_notification jsonb CHECK (
  mail_notification IS NULL OR (jsonb_typeof(mail_notification)='object' AND octet_length(mail_notification::text)<=1024)
 );



-- mail-notification-state
-- Private mail notification delivery state; no provider credentials or content.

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



-- mail-notification-delivery
-- Hosted candidate, apply only in the consolidated release. No raw push key,
-- auth session, or endpoint table access is granted to the Oracle runtime.

CREATE OR REPLACE FUNCTION sho_connect_one_private.resolve_mail_push_device(
 p_owner uuid,p_session uuid,p_profile text,p_endpoint text,p_device uuid
) RETURNS uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $fn$
 SELECT d.id FROM public.sho_push_devices_v3 d
 WHERE p_profile IN ('z','m')
   AND d.user_id=p_owner AND d.profile_key=CASE p_profile WHEN 'z' THEN 'zsolt' WHEN 'm' THEN 'monika' END
   AND d.enabled AND d.last_test_at IS NOT NULL
   AND ((p_endpoint IS NOT NULL AND p_device IS NULL AND d.endpoint=p_endpoint)
     OR (p_endpoint IS NULL AND p_device IS NOT NULL AND d.id=p_device))
   AND EXISTS(SELECT 1 FROM public.hh_profile_access a WHERE a.user_id=p_owner AND a.profile_key=d.profile_key)
   AND sho_connect_one_private.session_is_present(p_owner,p_session)
 LIMIT 1
$fn$;
REVOKE ALL ON FUNCTION sho_connect_one_private.resolve_mail_push_device(uuid,uuid,text,text,uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION sho_connect_one_private.resolve_mail_push_device(uuid,uuid,text,text,uuid) TO sho_connect_one_runtime;
CREATE TABLE IF NOT EXISTS public.sho_connect_one_mail_push_receipts (
 event_id uuid PRIMARY KEY,
 created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
ALTER TABLE public.sho_connect_one_mail_push_receipts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.sho_connect_one_mail_push_receipts FROM PUBLIC,anon,authenticated;
GRANT INSERT,SELECT,DELETE ON public.sho_connect_one_mail_push_receipts TO service_role;



-- widget-device
-- Hosted-only native read lease. No bearer secrets or provider credentials stored.

CREATE TABLE IF NOT EXISTS sho_connect_one_private.widget_devices (
 owner_id uuid NOT NULL, session_id uuid NOT NULL, profile text NOT NULL CHECK(profile IN ('z','m')),
 key_hash text NOT NULL UNIQUE CHECK(key_hash ~ '^[0-9a-f]{64}$'),
 show_titles boolean NOT NULL DEFAULT false, expires_at timestamptz NOT NULL,
 PRIMARY KEY(owner_id,profile)
);
ALTER TABLE sho_connect_one_private.widget_devices ENABLE ROW LEVEL SECURITY;
ALTER TABLE sho_connect_one_private.widget_devices FORCE ROW LEVEL SECURITY;
REVOKE ALL ON sho_connect_one_private.widget_devices FROM PUBLIC,anon,authenticated,service_role;
GRANT SELECT,INSERT,UPDATE,DELETE ON sho_connect_one_private.widget_devices TO sho_connect_one_broker;
DROP POLICY IF EXISTS broker_widget_devices ON sho_connect_one_private.widget_devices;
CREATE POLICY broker_widget_devices ON sho_connect_one_private.widget_devices FOR ALL TO sho_connect_one_broker USING(true) WITH CHECK(true);
CREATE OR REPLACE FUNCTION sho_connect_one_private.widget_session_allowed(p_owner uuid,p_session uuid,p_profile text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $fn$
 SELECT p_profile IN ('z','m') AND sho_connect_one_private.session_is_present(p_owner,p_session)
 AND EXISTS(SELECT 1 FROM public.hh_profile_access a WHERE a.user_id=p_owner AND a.profile_key=CASE p_profile WHEN 'z' THEN 'zsolt' WHEN 'm' THEN 'monika' END)
$fn$;
REVOKE ALL ON FUNCTION sho_connect_one_private.widget_session_allowed(uuid,uuid,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION sho_connect_one_private.widget_session_allowed(uuid,uuid,text) TO sho_connect_one_runtime;


COMMIT;
