CREATE TABLE sho_connect_one_private.profile_account_order (
  owner_id uuid NOT NULL,
  profile text NOT NULL CHECK (profile IN ('z','m')),
  account_order jsonb NOT NULL DEFAULT '[]'::jsonb
    CHECK (jsonb_typeof(account_order) = 'array' AND jsonb_array_length(account_order) <= 50),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (owner_id, profile)
);

ALTER TABLE sho_connect_one_private.profile_account_order ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE sho_connect_one_private.profile_account_order FROM PUBLIC, anon, authenticated;
GRANT USAGE ON SCHEMA sho_connect_one_private TO authenticated;

CREATE OR REPLACE FUNCTION sho_connect_one_private.get_account_order_v1(p_profile text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_owner uuid := auth.uid();
  v_order jsonb;
  v_profile_key text;
BEGIN
  IF v_owner IS NULL THEN
    RAISE EXCEPTION 'authentication_required' USING ERRCODE = '42501';
  END IF;
  IF p_profile IS NULL OR p_profile NOT IN ('z','m') THEN
    RAISE EXCEPTION 'invalid_profile' USING ERRCODE = '22023';
  END IF;
  v_profile_key := CASE p_profile WHEN 'z' THEN 'zsolt' ELSE 'monika' END;
  IF NOT EXISTS (
    SELECT 1 FROM public.hh_profile_access pa
    WHERE pa.user_id = v_owner AND pa.profile_key = v_profile_key
  ) THEN
    RAISE EXCEPTION 'unauthorized_profile' USING ERRCODE = '42501';
  END IF;
  SELECT account_order INTO v_order
  FROM sho_connect_one_private.profile_account_order
  WHERE owner_id = v_owner AND profile = p_profile;
  RETURN COALESCE(v_order, '[]'::jsonb);
END
$function$;

CREATE OR REPLACE FUNCTION sho_connect_one_private.save_account_order_v1(
  p_profile text,
  p_order jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_owner uuid := auth.uid();
  v_profile_key text;
  v_count integer;
  v_unique_count integer;
BEGIN
  IF v_owner IS NULL THEN
    RAISE EXCEPTION 'authentication_required' USING ERRCODE = '42501';
  END IF;
  IF p_profile IS NULL OR p_profile NOT IN ('z','m') THEN
    RAISE EXCEPTION 'invalid_profile' USING ERRCODE = '22023';
  END IF;
  IF p_order IS NULL OR jsonb_typeof(p_order) <> 'array' OR jsonb_array_length(p_order) > 50 THEN
    RAISE EXCEPTION 'invalid_account_order' USING ERRCODE = '22023';
  END IF;
  v_profile_key := CASE p_profile WHEN 'z' THEN 'zsolt' ELSE 'monika' END;
  IF NOT EXISTS (
    SELECT 1 FROM public.hh_profile_access pa
    WHERE pa.user_id = v_owner AND pa.profile_key = v_profile_key
  ) THEN
    RAISE EXCEPTION 'unauthorized_profile' USING ERRCODE = '42501';
  END IF;
  SELECT count(*), count(DISTINCT item.value #>> '{}')
    INTO v_count, v_unique_count
  FROM jsonb_array_elements(p_order) AS item(value);
  IF v_count <> v_unique_count OR EXISTS (
    SELECT 1
    FROM jsonb_array_elements(p_order) AS item(value)
    WHERE jsonb_typeof(item.value) <> 'string'
       OR (item.value #>> '{}') !~ ('^\["' || p_profile || '","(gmail|outlook|m365)","[0-9a-fA-F-]{36}"\]$')
  ) THEN
    RAISE EXCEPTION 'invalid_account_order' USING ERRCODE = '22023';
  END IF;
  IF EXISTS (
    SELECT 1
    FROM jsonb_array_elements_text(p_order) AS item(account_key)
    WHERE NOT EXISTS (
      SELECT 1
      FROM sho_connect_one_private.connections c
      WHERE c.owner_id = v_owner::text
        AND c.profile = p_profile
        AND item.account_key::jsonb = jsonb_build_array(c.profile, c.provider, c.connection_id)
    )
  ) THEN
    RAISE EXCEPTION 'account_order_contains_unowned_connection' USING ERRCODE = '42501';
  END IF;
  INSERT INTO sho_connect_one_private.profile_account_order(owner_id, profile, account_order, updated_at)
  VALUES (v_owner, p_profile, p_order, now())
  ON CONFLICT (owner_id, profile)
  DO UPDATE SET account_order = EXCLUDED.account_order, updated_at = now();
  RETURN jsonb_build_object('ok', true, 'profile', p_profile, 'order', p_order);
END
$function$;

REVOKE ALL ON FUNCTION sho_connect_one_private.get_account_order_v1(text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION sho_connect_one_private.save_account_order_v1(text,jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION sho_connect_one_private.get_account_order_v1(text) TO authenticated;
GRANT EXECUTE ON FUNCTION sho_connect_one_private.save_account_order_v1(text,jsonb) TO authenticated;

CREATE OR REPLACE FUNCTION public.sho_connect_one_get_account_order_v1(p_profile text)
RETURNS jsonb
LANGUAGE sql
SECURITY INVOKER
SET search_path = ''
AS $wrapper$
  SELECT sho_connect_one_private.get_account_order_v1(p_profile);
$wrapper$;

CREATE OR REPLACE FUNCTION public.sho_connect_one_save_account_order_v1(p_profile text, p_order jsonb)
RETURNS jsonb
LANGUAGE sql
SECURITY INVOKER
SET search_path = ''
AS $wrapper$
  SELECT sho_connect_one_private.save_account_order_v1(p_profile, p_order);
$wrapper$;

REVOKE ALL ON FUNCTION public.sho_connect_one_get_account_order_v1(text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.sho_connect_one_save_account_order_v1(text,jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.sho_connect_one_get_account_order_v1(text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.sho_connect_one_save_account_order_v1(text,jsonb) TO authenticated;
