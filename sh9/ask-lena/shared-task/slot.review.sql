-- REVIEW CANDIDATE ONLY. Not a migration; do not apply to production.
-- A single durable slot for Ask Lena 2 + Connect One Smart Answer.
-- No expiry/reclaim on time alone. Explicit quiescence is required.
begin;
create schema sho_intelligence_private;
revoke all on schema sho_intelligence_private from public, anon, authenticated;
grant usage on schema sho_intelligence_private to service_role;
create table sho_intelligence_private.shared_task_v1 (
  singleton boolean primary key default true check(singleton),
  owner_id uuid, profile text check(profile in ('zsolt','monika')),
  kind text check(kind in ('ask','smart_reply')), request_id uuid, fence uuid, started_at timestamptz,
  check ((owner_id is null and profile is null and kind is null and request_id is null and fence is null and started_at is null)
      or (owner_id is not null and profile is not null and kind is not null and request_id is not null and fence is not null and started_at is not null))
);
insert into sho_intelligence_private.shared_task_v1(singleton) values(true);
alter table sho_intelligence_private.shared_task_v1 enable row level security;
alter table sho_intelligence_private.shared_task_v1 force row level security;
revoke all on sho_intelligence_private.shared_task_v1 from public, anon, authenticated, service_role;
grant select, update on sho_intelligence_private.shared_task_v1 to service_role;
create function public.sho_lena_shared_task_v1(p_op text,p_uid uuid,p_profile text,p_kind text,p_request uuid,p_fence uuid default null)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare new_fence uuid;
begin
  if p_uid is null or p_request is null or p_profile is null or p_profile not in ('zsolt','monika')
    or p_kind is null or p_kind not in ('ask','smart_reply') then
    return jsonb_build_object('ok',false,'code','denied');
  end if;
  if p_op='acquire' and p_fence is null then
    if not exists(select 1 from public.hh_profile_access where user_id=p_uid and profile_key=p_profile) then
      return jsonb_build_object('ok',false,'code','denied');
    end if;
    update sho_intelligence_private.shared_task_v1
      set owner_id=p_uid, profile=p_profile, kind=p_kind, request_id=p_request,
          fence=pg_catalog.gen_random_uuid(), started_at=pg_catalog.clock_timestamp()
      where singleton and fence is null returning fence into new_fence;
    if not found then return jsonb_build_object('ok',false,'code','busy'); end if;
    return jsonb_build_object('ok',true,'fence',new_fence);
  elsif p_op='release' and p_fence is not null then
    -- Server-only terminal proof is enforced by the trusted caller. Exact fence
    -- and identity required even if consent has since been withdrawn.
    update sho_intelligence_private.shared_task_v1
      set owner_id=null,profile=null,kind=null,request_id=null,fence=null,started_at=null
      where singleton and owner_id=p_uid and profile=p_profile and kind=p_kind
        and request_id=p_request and fence=p_fence;
    return jsonb_build_object('ok',found);
  end if;
  return jsonb_build_object('ok',false,'code','denied');
end $$;
revoke all on function public.sho_lena_shared_task_v1(text,uuid,text,text,uuid,uuid) from public,anon,authenticated;
grant execute on function public.sho_lena_shared_task_v1(text,uuid,text,text,uuid,uuid) to service_role;
commit;
