begin;
alter table sho_smart_reply_pilot_private.mobile_uat_v1 drop constraint mobile_uat_v1_language_check;
alter table sho_smart_reply_pilot_private.mobile_uat_v1 add constraint mobile_uat_v1_language_check check(language in ('hu','en','custom_generate','custom_refine'));
alter table sho_smart_reply_pilot_private.mobile_uat_v1 add column validated boolean not null default false;
grant update(validated) on sho_smart_reply_pilot_private.mobile_uat_v1 to service_role;
create function public.sho_smart_reply_mobile_custom_v1(p_op text,p_uid uuid,p_case text,p_run uuid,p_valid boolean default false)
returns jsonb language plpgsql security invoker set search_path='' as $$
begin
 if p_uid is null or p_run is null or p_case is null or p_case not in ('custom_generate','custom_refine') or p_valid is null
 or not exists(select 1 from sho_smart_reply_pilot_private.claim_v1 where singleton and owner_id=p_uid)
 then return jsonb_build_object('ok',false);end if;
 perform pg_catalog.pg_advisory_xact_lock(20261231,1449);
 if p_op='claim' then
 if p_valid or pg_catalog.clock_timestamp()>='2027-01-03T00:00:00Z'::timestamptz
 or not exists(select 1 from public.hh_profile_access where user_id=p_uid and profile_key='zsolt')
 or exists(select 1 from sho_smart_reply_pilot_private.mobile_uat_v1 where finished_at is null)
 or (p_case='custom_refine' and not exists(select 1 from sho_smart_reply_pilot_private.mobile_uat_v1 where language='custom_generate' and owner_id=p_uid and validated and finished_at is not null))
 then return jsonb_build_object('ok',false);end if;
 insert into sho_smart_reply_pilot_private.mobile_uat_v1(language,owner_id,run_id)
 values(p_case,p_uid,p_run) on conflict do nothing;
 return jsonb_build_object('ok',found);
 elsif p_op='finish' then
 update sho_smart_reply_pilot_private.mobile_uat_v1 set finished_at=pg_catalog.clock_timestamp(),validated=p_valid
 where language=p_case and owner_id=p_uid and run_id=p_run and finished_at is null;
 return jsonb_build_object('ok',found);
 end if;
 return jsonb_build_object('ok',false);
end $$;
revoke all on function public.sho_smart_reply_mobile_custom_v1(text,uuid,text,uuid,boolean) from public,anon,authenticated;
grant execute on function public.sho_smart_reply_mobile_custom_v1(text,uuid,text,uuid,boolean) to service_role;
commit;