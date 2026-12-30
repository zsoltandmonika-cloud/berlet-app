-- STAGED ONLY. Do not execute on production until offline PostgreSQL QA and review.
-- Extend the existing shared Voice IN/OUT claim table; no second balance.
-- First v4 canary: 60 seconds maximum provider wall time, $0.10 estimated reserve.
-- The old v2 caller and its global lock / one-active index are unchanged.
begin;
alter table public.sho_voice_readback_claim_v2
 drop constraint sho_voice_readback_claim_v2_reserved_nano_check,
 add constraint sho_voice_readback_claim_v2_reserved_nano_check
 check (reserved_nano in (50000000,100000000));
create function public.sho_voice_narration_claim_v4(
 p_request uuid,p_owner uuid,p_profile text,p_remaining_nano bigint,
 p_checked_at timestamptz,p_max_seconds integer
) returns text language plpgsql security invoker set search_path='' as $$
declare recent_nano bigint; reserve_nano constant bigint:=100000000;
begin
 -- Zsolt-only synthetic/non-private canary. Caller separately verifies auth and scope.
 if p_request is null or p_owner is null or p_profile is distinct from 'z'
    or p_max_seconds is distinct from 60 or p_remaining_nano is null
    or p_checked_at is null or not pg_catalog.isfinite(p_checked_at)
    or p_checked_at>pg_catalog.clock_timestamp()+interval '30 seconds'
    or p_checked_at<pg_catalog.clock_timestamp()-interval '10 minutes'
 then return 'credit_gate_failed'; end if;
 perform pg_catalog.pg_advisory_xact_lock(126190582,2);
 -- Recheck after lock acquisition.
 if p_checked_at<pg_catalog.clock_timestamp()-interval '10 minutes' then return 'credit_gate_failed'; end if;
 if exists(select 1 from public.sho_voice_readback_claim_v2 where request_id=p_request)
 then return 'request_already_claimed'; end if;
 -- Preserve existing v2 expiry. Server must enforce the 60s provider deadline
 -- and close/terminate independently, well within this 120s expiry window.
 update public.sho_voice_readback_claim_v2 set status='expired',completed_at=pg_catalog.clock_timestamp()
  where status='generating' and claimed_at<pg_catalog.clock_timestamp()-interval '2 minutes';
 if exists(select 1 from public.sho_voice_readback_claim_v2 where status='generating')
 then return 'voice_busy'; end if;
 select coalesce(sum(reserved_nano),0) into recent_nano
 from public.sho_voice_readback_claim_v2 where claimed_at>=pg_catalog.clock_timestamp()-interval '1 hour';
 -- Keep the common $0.25 floor plus all recent attempts (including failures).
 -- This is a conservative allowance against lagged estimates, not a provider hard cap.
 if p_remaining_nano<250000000+recent_nano+reserve_nano then return 'credit_gate_failed'; end if;
 insert into public.sho_voice_readback_claim_v2(request_id,owner_id,profile,status,claimed_at,reserved_nano)
 values(p_request,p_owner,p_profile,'generating',pg_catalog.clock_timestamp(),reserve_nano);
 return 'claimed';
end;
$$;
revoke all on function public.sho_voice_narration_claim_v4(uuid,uuid,text,bigint,timestamptz,integer)
 from public,anon,authenticated,service_role;
grant execute on function public.sho_voice_narration_claim_v4(uuid,uuid,text,bigint,timestamptz,integer)
 to service_role;
commit;
