-- Review candidate. No policy rows or live activation. Existing grant/gesture
-- foundation must already exist. Only tightly scoped private functions are
-- executable by the Oracle role; no OpenAI key or service-role key on Oracle.
begin;
create table sho_intelligence_private.reply_relay_policy_v1(
 owner_id uuid not null, profile text not null check(profile in ('zsolt','monika')),
 enabled boolean not null default false, global_ready boolean not null default false,
 primary key(owner_id,profile)
);
alter table sho_intelligence_private.reply_relay_policy_v1 enable row level security;
alter table sho_intelligence_private.reply_relay_policy_v1 force row level security;
revoke all on sho_intelligence_private.reply_relay_policy_v1 from public,anon,authenticated,service_role,sho_connect_one_runtime;
grant usage on schema sho_intelligence_private to sho_connect_one_runtime;
create function sho_intelligence_private.reply_relay_access_v1(p_uid uuid,p_session uuid,p_profile text)
returns boolean language sql stable security definer set search_path='' as $$
 select coalesce(p_profile in ('zsolt','monika') and p_uid is not null and p_session is not null
 and exists(select 1 from sho_intelligence_private.reply_relay_policy_v1 p
  where p.owner_id=p_uid and p.profile=p_profile and p.enabled and p.global_ready)
 and exists(select 1 from public.hh_profile_access a where a.user_id=p_uid and a.profile_key=p_profile)
 and exists(select 1 from auth.sessions s where s.id=p_session and s.user_id=p_uid and (s.not_after is null or s.not_after>pg_catalog.statement_timestamp())),false)
$$;
revoke all on function sho_intelligence_private.reply_relay_access_v1(uuid,uuid,text) from public,anon,authenticated,service_role,sho_connect_one_runtime;
grant execute on function sho_intelligence_private.reply_relay_access_v1(uuid,uuid,text) to sho_connect_one_runtime,service_role;
create function sho_intelligence_private.reply_relay_issue_v1(p_uid uuid,p_session uuid,p_profile text,p_request uuid,p_operation text,p_deadline bigint,p_context text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare claimed jsonb;
begin
 if not sho_intelligence_private.reply_relay_access_v1(p_uid,p_session,p_profile)
  or p_operation is null or p_operation not in ('generate','refine')
  or p_context is null or p_context !~ '^[0-9a-f]{64}$'
 then return jsonb_build_object('ok',false);end if;
 claimed:=public.sho_reply_gesture_claim_v1(p_uid,p_session,p_profile,p_request,p_deadline);
 if claimed->>'ok' is distinct from 'true' then return jsonb_build_object('ok',false);end if;
 return public.sho_reply_grant_v1('issue',p_uid,p_session,p_profile,p_request,p_operation,p_deadline,p_context,null);
end $$;
revoke all on function sho_intelligence_private.reply_relay_issue_v1(uuid,uuid,text,uuid,text,bigint,text) from public,anon,authenticated,service_role,sho_connect_one_runtime;
grant execute on function sho_intelligence_private.reply_relay_issue_v1(uuid,uuid,text,uuid,text,bigint,text) to sho_connect_one_runtime;
create function public.sho_reply_relay_access_v1(p_uid uuid,p_session uuid,p_profile text)
returns jsonb language sql stable security invoker set search_path='' as $$
 select jsonb_build_object('ok',sho_intelligence_private.reply_relay_access_v1(p_uid,p_session,p_profile))
$$;
revoke all on function public.sho_reply_relay_access_v1(uuid,uuid,text) from public,anon,authenticated,sho_connect_one_runtime;
grant execute on function public.sho_reply_relay_access_v1(uuid,uuid,text) to service_role;
commit;
