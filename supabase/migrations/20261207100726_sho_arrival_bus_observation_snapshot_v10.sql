-- Server-only rolling public-transit snapshot. No user/profile data, no additional BKK poll.
CREATE TABLE public.sho_arrival_bus_snapshot_v10 (
 singleton boolean PRIMARY KEY DEFAULT true CHECK(singleton),
 generated_ms bigint NOT NULL,
 observations jsonb NOT NULL CHECK(jsonb_typeof(observations)='array')
);
ALTER TABLE public.sho_arrival_bus_snapshot_v10 ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.sho_arrival_bus_snapshot_v10 FROM PUBLIC,anon,authenticated;
GRANT SELECT,INSERT,UPDATE ON public.sho_arrival_bus_snapshot_v10 TO service_role;
CREATE FUNCTION public.sho_arrival_exchange_bus_snapshot_v10(p_generated_ms bigint,p_observations jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $function$
DECLARE old_ms bigint; old_obs jsonb;
BEGIN
 IF p_generated_ms IS NULL OR p_generated_ms<=0 OR jsonb_typeof(p_observations) IS DISTINCT FROM 'array' THEN RETURN NULL; END IF;
 PERFORM pg_catalog.pg_advisory_xact_lock(80311610);
 SELECT generated_ms,observations INTO old_ms,old_obs FROM public.sho_arrival_bus_snapshot_v10 WHERE singleton;
 IF old_ms IS NOT NULL AND p_generated_ms<=old_ms THEN RETURN NULL; END IF;
 INSERT INTO public.sho_arrival_bus_snapshot_v10(singleton,generated_ms,observations) VALUES(true,p_generated_ms,p_observations)
 ON CONFLICT(singleton) DO UPDATE SET generated_ms=excluded.generated_ms,observations=excluded.observations;
 IF old_ms IS NULL THEN RETURN NULL; END IF;
 RETURN pg_catalog.jsonb_build_object('generatedMs',old_ms,'observations',old_obs);
END $function$;
REVOKE ALL ON FUNCTION public.sho_arrival_exchange_bus_snapshot_v10(bigint,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.sho_arrival_exchange_bus_snapshot_v10(bigint,jsonb) TO service_role;
