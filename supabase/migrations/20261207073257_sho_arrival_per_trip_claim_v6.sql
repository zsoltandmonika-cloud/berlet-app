-- Persistent per-journey idempotency for scheduled SmartArrival rules.
-- Existing one-shot pilot rows remain untouched.
ALTER TABLE public.sho_arrival_activations_v1
 ADD COLUMN watch_rule_id uuid,
 ADD COLUMN watch_activation_id uuid,
 ADD COLUMN trip_instance_key text,
 ADD CONSTRAINT sho_arrival_multi_event_link_check CHECK (
  (watch_activation_id IS NULL AND trip_instance_key IS NULL)
  OR (watch_rule_id IS NOT NULL AND watch_activation_id IS NOT NULL AND trip_instance_key IS NOT NULL AND length(trip_instance_key) BETWEEN 1 AND 160)
 );
CREATE UNIQUE INDEX sho_arrival_multi_trip_unique_v1
 ON public.sho_arrival_activations_v1(watch_rule_id,route_key,direction_id,stop_id,trigger_kind,trip_instance_key)
 WHERE trip_instance_key IS NOT NULL AND watch_rule_id IS NOT NULL;
CREATE OR REPLACE FUNCTION public.sho_arrival_claim_trip_v1(
 p_id uuid,p_event_key text,p_trip_instance_key text,p_observed_at timestamptz,p_delivery_expires_at timestamptz
) RETURNS uuid LANGUAGE sql SECURITY INVOKER SET search_path='' AS $function$
 INSERT INTO public.sho_arrival_activations_v1(
 user_id,profile_key,device_id,route_key,direction_id,stop_id,trigger_kind,armed_at,expires_at,
 state,event_key,observed_at,claimed_at,delivery_expires_at,watch_rule_id,watch_activation_id,trip_instance_key)
 SELECT a.user_id,a.profile_key,a.device_id,a.route_key,a.direction_id,a.stop_id,a.trigger_kind,a.armed_at,a.expires_at,
 'claimed',p_event_key,p_observed_at,statement_timestamp(),p_delivery_expires_at,a.watch_rule_id,a.id,p_trip_instance_key
 FROM public.sho_arrival_activations_v1 a
 WHERE a.id=p_id AND a.state='armed' AND a.event_key IS NULL AND a.watch_rule_id IS NOT NULL
 AND a.watch_activation_id IS NULL AND a.trip_instance_key IS NULL
 AND a.armed_at<=statement_timestamp() AND a.expires_at>statement_timestamp()
 AND p_observed_at>=a.armed_at AND p_observed_at<=statement_timestamp()
 AND p_observed_at>=statement_timestamp()-interval '30 seconds'
 AND p_delivery_expires_at>statement_timestamp()
 AND p_delivery_expires_at<=least(a.expires_at,p_observed_at+interval '60 seconds')
 AND length(p_event_key) BETWEEN 1 AND 1000 AND length(p_trip_instance_key) BETWEEN 1 AND 160
 AND EXISTS (SELECT 1 FROM public.sho_push_devices_v3 d WHERE d.id=a.device_id AND d.user_id=a.user_id AND d.profile_key=a.profile_key AND d.enabled AND d.last_test_at IS NOT NULL)
 AND EXISTS (SELECT 1 FROM public.hh_profile_access h WHERE h.user_id=a.user_id AND h.profile_key=a.profile_key)
 FOR UPDATE OF a
 ON CONFLICT (watch_rule_id,route_key,direction_id,stop_id,trigger_kind,trip_instance_key)
 WHERE trip_instance_key IS NOT NULL AND watch_rule_id IS NOT NULL DO NOTHING
 RETURNING id
$function$;
REVOKE ALL ON FUNCTION public.sho_arrival_claim_trip_v1(uuid,text,text,timestamptz,timestamptz) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.sho_arrival_claim_trip_v1(uuid,text,text,timestamptz,timestamptz) TO service_role;
