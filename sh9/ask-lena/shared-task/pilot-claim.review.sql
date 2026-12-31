-- Fixed two-fixture, globally one-use diagnostic, same existing Supabase.
-- No mailbox text, API keys, or second accounting pool.
begin;
create schema sho_smart_reply_pilot_private;
revoke all on schema sho_smart_reply_pilot_private from public,anon,authenticated;
grant usage on schema sho_smart_reply_pilot_private to service_role;
create table sho_smart_reply_pilot_private.claim_v1(
 singleton boolean primary key default true check(singleton),
 owner_id uuid not null,run_id uuid not null unique,
 claimed_at timestamptz not null default clock_timestamp()
);
alter table sho_smart_reply_pilot_private.claim_v1 enable row level security;
alter table sho_smart_reply_pilot_private.claim_v1 force row level security;
revoke all on sho_smart_reply_pilot_private.claim_v1 from public,anon,authenticated,service_role;
grant select,insert on sho_smart_reply_pilot_private.claim_v1 to service_role;
create function public.sho_smart_reply_pilot_claim_v1(p_uid uuid,p_run uuid)
returns jsonb language plpgsql security invoker set search_path='' as $$
begin
 if p_uid is null or p_run is null or pg_catalog.clock_timestamp()>='2027-01-03T00:00:00Z'::timestamptz
 or not exists(select 1 from public.hh_profile_access where user_id=p_uid and profile_key='zsolt')
 then return jsonb_build_object('ok',false);end if;
 insert into sho_smart_reply_pilot_private.claim_v1(owner_id,run_id) values(p_uid,p_run)
 on conflict(singleton) do nothing;
 return jsonb_build_object('ok',found);
end $$;
revoke all on function public.sho_smart_reply_pilot_claim_v1(uuid,uuid) from public,anon,authenticated;
grant execute on function public.sho_smart_reply_pilot_claim_v1(uuid,uuid) to service_role;
commit;
