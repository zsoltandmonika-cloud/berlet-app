-- Hosted-only native read lease. No bearer secrets or provider credentials stored.
BEGIN;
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
