begin;
create table sho_smart_reply_pilot_private.mobile_uat_v1 (
 language text primary key check(language in ('hu','en')),
 owner_id uuid not null, run_id uuid not null unique,
 claimed_at timestamptz not null default pg_catalog.clock_timestamp(),
 finished_at timestamptz
);
alter table sho_smart_reply_pilot_private.mobile_uat_v1 enable row level security;
alter table sho_smart_reply_pilot_private.mobile_uat_v1 force row level security;
revoke all on sho_smart_reply_pilot_private.mobile_uat_v1 from public,anon,authenticated,service_role;
grant select,insert,update(finished_at) on sho_smart_reply_pilot_private.mobile_uat_v1 to service_role;
create function public.sho_smart_reply_mobile_uat_v1(p_op text,p_uid uuid,p_language text,p_run uuid)
returns jsonb language plpgsql security invoker set search_path='' as $$
begin
 if p_uid is null or p_run is null or p_language is null or p_language not in ('hu','en')
 or not exists(select 1 from sho_smart_reply_pilot_private.claim_v1 where singleton and owner_id=p_uid)
 then return jsonb_build_object('ok',false);end if;
 perform pg_catalog.pg_advisory_xact_lock(20261231,1449);
 if p_op='claim' then
  if pg_catalog.clock_timestamp()>='2027-01-03T00:00:00Z'::timestamptz
  or not exists(select 1 from public.hh_profile_access where user_id=p_uid and profile_key='zsolt')
  or exists(select 1 from sho_smart_reply_pilot_private.mobile_uat_v1 where finished_at is null)
  then return jsonb_build_object('ok',false);end if;
  insert into sho_smart_reply_pilot_private.mobile_uat_v1(language,owner_id,run_id)
  values(p_language,p_uid,p_run) on conflict do nothing;
  return jsonb_build_object('ok',found);
 elsif p_op='finish' then
  update sho_smart_reply_pilot_private.mobile_uat_v1 set finished_at=pg_catalog.clock_timestamp()
  where language=p_language and owner_id=p_uid and run_id=p_run and finished_at is null;
  return jsonb_build_object('ok',found);
 end if;
 return jsonb_build_object('ok',false);
end $$;
revoke all on function public.sho_smart_reply_mobile_uat_v1(text,uuid,text,uuid) from public,anon,authenticated;
grant execute on function public.sho_smart_reply_mobile_uat_v1(text,uuid,text,uuid) to service_role;
commit;