-- Review only. No activation rows. Preserve the existing reply policy.
begin;
create table sho_intelligence_private.compose_relay_policy_v1(
 owner_id uuid not null, profile text not null check(profile in ('zsolt','monika')),
 enabled boolean not null default false, primary key(owner_id,profile)
);
alter table sho_intelligence_private.compose_relay_policy_v1 enable row level security;
alter table sho_intelligence_private.compose_relay_policy_v1 force row level security;
revoke all on sho_intelligence_private.compose_relay_policy_v1 from public,anon,authenticated,service_role,sho_connect_one_runtime;
create function sho_intelligence_private.compose_relay_access_v1(p_uid uuid,p_session uuid,p_profile text)
returns boolean language sql stable security definer set search_path='' as $$
 select coalesce(sho_intelligence_private.reply_relay_access_v1(p_uid,p_session,p_profile)
 and exists(select 1 from sho_intelligence_private.compose_relay_policy_v1 p
 where p.owner_id=p_uid and p.profile=p_profile and p.enabled),false)
$$;
revoke all on function sho_intelligence_private.compose_relay_access_v1(uuid,uuid,text) from public,anon,authenticated,service_role,sho_connect_one_runtime;
grant execute on function sho_intelligence_private.compose_relay_access_v1(uuid,uuid,text) to sho_connect_one_runtime,service_role;
create function sho_intelligence_private.compose_relay_issue_v1(p_uid uuid,p_session uuid,p_profile text,p_request uuid,p_operation text,p_deadline bigint,p_context text)
returns jsonb language plpgsql security definer set search_path='' as $$
begin
 if not sho_intelligence_private.compose_relay_access_v1(p_uid,p_session,p_profile) then return jsonb_build_object('ok',false);end if;
 return sho_intelligence_private.reply_relay_issue_v1(p_uid,p_session,p_profile,p_request,p_operation,p_deadline,p_context);
end $$;
revoke all on function sho_intelligence_private.compose_relay_issue_v1(uuid,uuid,text,uuid,text,bigint,text) from public,anon,authenticated,service_role,sho_connect_one_runtime;
grant execute on function sho_intelligence_private.compose_relay_issue_v1(uuid,uuid,text,uuid,text,bigint,text) to sho_connect_one_runtime;
create function public.sho_compose_relay_access_v1(p_uid uuid,p_session uuid,p_profile text)
returns jsonb language sql stable security invoker set search_path='' as $$
 select jsonb_build_object('ok',sho_intelligence_private.compose_relay_access_v1(p_uid,p_session,p_profile))
$$;
revoke all on function public.sho_compose_relay_access_v1(uuid,uuid,text) from public,anon,authenticated,sho_connect_one_runtime;
grant execute on function public.sho_compose_relay_access_v1(uuid,uuid,text) to service_role;
commit;
