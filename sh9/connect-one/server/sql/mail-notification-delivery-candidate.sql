-- Hosted candidate, apply only in the consolidated release. No raw push key,
-- auth session, or endpoint table access is granted to the Oracle runtime.
BEGIN;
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
COMMIT;
