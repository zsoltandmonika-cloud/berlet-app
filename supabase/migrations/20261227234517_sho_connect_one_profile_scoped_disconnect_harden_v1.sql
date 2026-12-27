CREATE OR REPLACE FUNCTION sho_connect_one_private.remove_connection_v1(
  p_profile text,
  p_provider text,
  p_connection_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_owner uuid := auth.uid();
  v_profile_key text;
  v_connection sho_connect_one_private.connections%rowtype;
  v_other_profile_connection boolean := false;
  v_account_key text;
  v_deleted integer := 0;
BEGIN
  IF v_owner IS NULL THEN RETURN jsonb_build_object('ok',false,'error','authentication_required'); END IF;
  IF p_profile IS NULL OR p_profile NOT IN ('z','m')
     OR p_provider IS NULL OR p_provider NOT IN ('gmail','outlook','m365')
     OR p_connection_id IS NULL THEN
    RETURN jsonb_build_object('ok',false,'error','invalid_request');
  END IF;
  v_profile_key := CASE p_profile WHEN 'z' THEN 'zsolt' ELSE 'monika' END;
  IF NOT EXISTS (SELECT 1 FROM public.hh_profile_access pa WHERE pa.user_id=v_owner AND pa.profile_key=v_profile_key) THEN
    RETURN jsonb_build_object('ok',false,'error','unauthorized_profile');
  END IF;
  SELECT c.* INTO v_connection
  FROM sho_connect_one_private.connections c
  WHERE c.owner_id=v_owner::text AND c.profile=p_profile AND c.provider=p_provider AND c.connection_id=p_connection_id;
  IF NOT FOUND THEN RETURN jsonb_build_object('ok',false,'error','connection_not_found'); END IF;
  SELECT EXISTS (
    SELECT 1 FROM sho_connect_one_private.connections other_connection
    WHERE other_connection.owner_id=v_owner::text AND other_connection.profile<>p_profile
      AND other_connection.provider=v_connection.provider
      AND other_connection.issuer=v_connection.issuer
      AND other_connection.subject=v_connection.subject
  ) INTO v_other_profile_connection;
  v_account_key := '["' || p_profile || '","' || p_provider || '","' || p_connection_id::text || '"]';
  DELETE FROM public.sho_connect_one_calendar_event_labels
  WHERE profile_key=v_profile_key AND provider=p_provider AND connection_id=p_connection_id;
  UPDATE sho_connect_one_private.smart_folders sf
  SET rules=COALESCE((
    SELECT jsonb_agg(
      CASE WHEN jsonb_typeof(r.rule->'accountKeys')='array' THEN
        jsonb_set(r.rule,'{accountKeys}',COALESCE((
          SELECT jsonb_agg(k.value) FROM jsonb_array_elements(r.rule->'accountKeys') AS k(value)
          WHERE k.value #>> '{}' <> v_account_key
        ),'[]'::jsonb),true)
      ELSE r.rule END
    )
    FROM jsonb_array_elements(sf.rules) AS r(rule)
  ),'[]'::jsonb)
  WHERE sf.owner_id=v_owner::text AND sf.profile=p_profile;
  DELETE FROM sho_connect_one_private.connections
  WHERE owner_id=v_owner::text AND profile=p_profile AND provider=p_provider AND connection_id=p_connection_id;
  GET DIAGNOSTICS v_deleted=ROW_COUNT;
  IF v_deleted<>1 THEN RAISE EXCEPTION 'connection_remove_race'; END IF;
  RETURN jsonb_build_object('ok',true,'profile',p_profile,'provider',p_provider,'preserved_other_profile',v_other_profile_connection);
END
$function$;
REVOKE ALL ON FUNCTION sho_connect_one_private.remove_connection_v1(text,text,uuid) FROM PUBLIC, anon;
GRANT USAGE ON SCHEMA sho_connect_one_private TO authenticated;
GRANT EXECUTE ON FUNCTION sho_connect_one_private.remove_connection_v1(text,text,uuid) TO authenticated;
CREATE OR REPLACE FUNCTION public.sho_connect_one_remove_connection_v1(
  p_profile text,
  p_provider text,
  p_connection_id uuid
)
RETURNS jsonb
LANGUAGE sql
SECURITY INVOKER
SET search_path = ''
AS $wrapper$
  SELECT sho_connect_one_private.remove_connection_v1(p_profile,p_provider,p_connection_id);
$wrapper$;
REVOKE ALL ON FUNCTION public.sho_connect_one_remove_connection_v1(text,text,uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.sho_connect_one_remove_connection_v1(text,text,uuid) TO authenticated;
