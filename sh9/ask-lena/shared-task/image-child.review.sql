-- Review only. One image child per authenticated parent fence. No mail/content.
begin;
create table sho_intelligence_private.shared_image_child_v1(fence uuid primary key);
alter table sho_intelligence_private.shared_image_child_v1 enable row level security;
alter table sho_intelligence_private.shared_image_child_v1 force row level security;
revoke all on sho_intelligence_private.shared_image_child_v1 from public,anon,authenticated,service_role;
grant select,insert,delete on sho_intelligence_private.shared_image_child_v1 to service_role;
create function public.sho_shared_image_child_v1(p_uid uuid,p_profile text,p_fence uuid)
returns jsonb language plpgsql security invoker set search_path='' as $$
begin
 if p_uid is null or p_profile is null or p_fence is null or p_profile not in ('zsolt','monika')
 or not exists(select 1 from public.hh_profile_access where user_id=p_uid and profile_key=p_profile)
 then return jsonb_build_object('ok',false);end if;
 -- Serialize with root release/acquire. A completed or unrelated root cannot
 -- authorize a child; replay of the current fence cannot start another child.
 perform 1 from sho_intelligence_private.shared_task_v1
 where singleton and owner_id=p_uid and profile=p_profile and kind='ask' and fence=p_fence for update;
 if not found then return jsonb_build_object('ok',false);end if;
 delete from sho_intelligence_private.shared_image_child_v1 where fence<>p_fence;
 insert into sho_intelligence_private.shared_image_child_v1(fence) values(p_fence) on conflict do nothing;
 return jsonb_build_object('ok',found);
end $$;
revoke all on function public.sho_shared_image_child_v1(uuid,text,uuid) from public,anon,authenticated;
grant execute on function public.sho_shared_image_child_v1(uuid,text,uuid) to service_role;
commit;
