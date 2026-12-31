-- REVIEW ONLY. Disposable PostgreSQL QA first, not an applied migration.
-- Request IDs are single-use for the authenticated session, even after the
-- short-lived content grant expires. No mail text, address, digest or key.
begin;
create table sho_intelligence_private.reply_gesture_v1 (
 owner_id uuid not null, session_id uuid not null, request_id uuid not null,
 profile text not null check(profile in ('zsolt','monika')),
 claimed_at timestamptz not null default pg_catalog.clock_timestamp(),
 primary key(owner_id,session_id,request_id)
);
alter table sho_intelligence_private.reply_gesture_v1 enable row level security;
alter table sho_intelligence_private.reply_gesture_v1 force row level security;
revoke all on sho_intelligence_private.reply_gesture_v1 from public,anon,authenticated,service_role;
grant insert,select on sho_intelligence_private.reply_gesture_v1 to service_role;
create function public.sho_reply_gesture_claim_v1(p_uid uuid,p_session uuid,p_profile text,p_request uuid,p_deadline bigint)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare at_ms bigint;
begin
 at_ms:=floor(extract(epoch from pg_catalog.clock_timestamp())*1000)::bigint;
 if p_uid is null or p_session is null or p_request is null or p_profile is null
  or p_profile not in ('zsolt','monika') or p_deadline is null
  or p_deadline<=at_ms or p_deadline>at_ms+15000 then return jsonb_build_object('ok',false);end if;
 -- Live session authentication remains the responsibility of the trusted caller.
 if not exists(select 1 from public.hh_profile_access where user_id=p_uid and profile_key=p_profile)
 then return jsonb_build_object('ok',false);end if;
 insert into sho_intelligence_private.reply_gesture_v1(owner_id,session_id,request_id,profile)
 values(p_uid,p_session,p_request,p_profile)
 on conflict(owner_id,session_id,request_id) do nothing;
 return jsonb_build_object('ok',found);
end $$;
revoke all on function public.sho_reply_gesture_claim_v1(uuid,uuid,text,uuid,bigint) from public,anon,authenticated;
grant execute on function public.sho_reply_gesture_claim_v1(uuid,uuid,text,uuid,bigint) to service_role;
-- Do not remove a live session's claims merely because the 15-second grant
-- expired. Administrative cleanup must independently establish irreversible
-- session invalidation; no automatic deletion or cleanup is provided here.
commit;
