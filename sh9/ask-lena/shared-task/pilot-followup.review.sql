-- One separately approved HU follow-up; preserve the consumed original claim.
begin;
alter table sho_smart_reply_pilot_private.claim_v1
 add column followup_run uuid unique,
 add column followup_at timestamptz,
 add constraint claim_followup_pair check ((followup_run is null)=(followup_at is null));
grant update(followup_run,followup_at) on sho_smart_reply_pilot_private.claim_v1 to service_role;
create function public.sho_smart_reply_pilot_followup_v1(p_uid uuid,p_run uuid)
returns jsonb language plpgsql security invoker set search_path='' as $$
begin
 if p_uid is null or p_run is null or pg_catalog.clock_timestamp()>='2027-01-03T00:00:00Z'::timestamptz
 or not exists(select 1 from public.hh_profile_access where user_id=p_uid and profile_key='zsolt')
 then return jsonb_build_object('ok',false);end if;
 update sho_smart_reply_pilot_private.claim_v1 set followup_run=p_run,followup_at=pg_catalog.clock_timestamp()
 where singleton and owner_id=p_uid and followup_run is null and p_run<>run_id;
 return jsonb_build_object('ok',found);
end $$;
revoke all on function public.sho_smart_reply_pilot_followup_v1(uuid,uuid) from public,anon,authenticated;
grant execute on function public.sho_smart_reply_pilot_followup_v1(uuid,uuid) to service_role;
commit;
