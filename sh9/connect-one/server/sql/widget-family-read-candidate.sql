-- Review candidate only. Do not apply before native/runtime QA and scoped SQL verification.
-- Existing authenticated family-calendar policy stays unchanged.
BEGIN;
GRANT SELECT (owner_user_id,kind,label,month_day) ON public.sho_connect_one_family_dates_v1 TO sho_connect_one_runtime;
CREATE POLICY co_family_widget_read ON public.sho_connect_one_family_dates_v1
FOR SELECT TO sho_connect_one_runtime USING (
 EXISTS (
  SELECT 1 FROM sho_connect_one_private.widget_devices w
  WHERE w.owner_id=sho_connect_one_family_dates_v1.owner_user_id
    AND w.key_hash=current_setting('sho.widget_key_hash',true)
    AND w.profile=current_setting('sho.widget_profile',true)
    AND w.show_titles IS TRUE AND w.expires_at>clock_timestamp()
    AND sho_connect_one_private.widget_session_allowed(w.owner_id,w.session_id,'z')
    AND sho_connect_one_private.widget_session_allowed(w.owner_id,w.session_id,'m')
 )
);
COMMIT;
-- Rollback: DROP POLICY co_family_widget_read ON public.sho_connect_one_family_dates_v1;
-- REVOKE SELECT (owner_user_id,kind,label,month_day) ON public.sho_connect_one_family_dates_v1 FROM sho_connect_one_runtime;
