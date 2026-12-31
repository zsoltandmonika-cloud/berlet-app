-- REVIEW ONLY. Disposable QA first. Never issue grants to an unapproved provider.
-- Store an opaque, keyed context proof, not a mailbox address, message ID, body,
-- instruction, credentials or plaintext content hash. TTL at most 15 seconds.
begin;
create table sho_intelligence_private.reply_grant_v1 (
 grant_id uuid primary key default pg_catalog.gen_random_uuid(),
 owner_id uuid not null, session_id uuid not null,
 profile text not null check(profile in ('zsolt','monika')),
 request_id uuid not null, operation text not null check(operation in ('generate','refine')),
 context_tag text not null check(context_tag ~ '^[0-9a-f]{64}$'),
 deadline_ms bigint not null, redeemed boolean not null default false,
 revoked boolean not null default false,
 unique(owner_id,session_id,request_id)
);
alter table sho_intelligence_private.reply_grant_v1 enable row level security;
alter table sho_intelligence_private.reply_grant_v1 force row level security;
revoke all on sho_intelligence_private.reply_grant_v1 from public,anon,authenticated,service_role;
grant select,insert,update,delete on sho_intelligence_private.reply_grant_v1 to service_role;
create function public.sho_reply_grant_v1(p_op text,p_uid uuid,p_session uuid,p_profile text,
 p_request uuid,p_operation text,p_deadline bigint,p_context text,p_grant uuid default null)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare at_ms bigint; new_id uuid; permitted boolean;
begin
 at_ms:=floor(extract(epoch from pg_catalog.clock_timestamp())*1000)::bigint;
 if p_op is null or p_uid is null or p_session is null or p_request is null
  or p_profile is null or p_profile not in ('zsolt','monika')
  or p_operation is null or p_operation not in ('generate','refine')
  or p_deadline is null or p_context is null or p_context !~ '^[0-9a-f]{64}$'
  then return jsonb_build_object('ok',false); end if;
 -- Bounded metadata; purge on subsequent valid service activity. A separate
 -- scheduled/administrative expiry purge is required before production.
 delete from sho_intelligence_private.reply_grant_v1 where deadline_ms<=at_ms;
 if p_deadline<=at_ms or p_deadline>at_ms+15000 then return jsonb_build_object('ok',false);end if;
 -- The trusted server must ALSO check current authenticated session, consent,
 -- message selection and entitlement before each invocation.
 if p_op<>'revoke' and not exists(
  select 1 from public.hh_profile_access where user_id=p_uid and profile_key=p_profile
 ) then return jsonb_build_object('ok',false);end if;
 if p_op='issue' and p_grant is null then
  insert into sho_intelligence_private.reply_grant_v1(owner_id,session_id,profile,request_id,operation,context_tag,deadline_ms)
  values(p_uid,p_session,p_profile,p_request,p_operation,p_context,p_deadline)
  on conflict(owner_id,session_id,request_id) do nothing returning grant_id into new_id;
  if not found then return jsonb_build_object('ok',false);end if;
  return jsonb_build_object('ok',true,'grantId',new_id);
 end if;
 if p_grant is null then return jsonb_build_object('ok',false);end if;
 if p_op='redeem' then
  -- One UPDATE wins even if multiple server instances redeem concurrently.
  update sho_intelligence_private.reply_grant_v1 set redeemed=true
   where grant_id=p_grant and owner_id=p_uid and session_id=p_session and profile=p_profile
    and request_id=p_request and operation=p_operation and context_tag=p_context and deadline_ms=p_deadline
    and deadline_ms>floor(extract(epoch from pg_catalog.clock_timestamp())*1000)::bigint
    and not redeemed and not revoked;
  permitted:=found;
 elsif p_op='revoke' then
  update sho_intelligence_private.reply_grant_v1 set revoked=true
   where grant_id=p_grant and owner_id=p_uid and session_id=p_session and profile=p_profile
    and request_id=p_request and operation=p_operation and context_tag=p_context and deadline_ms=p_deadline;
  permitted:=found;
 elsif p_op in ('inspect','confirm') then
  select exists(select 1 from sho_intelligence_private.reply_grant_v1
   where grant_id=p_grant and owner_id=p_uid and session_id=p_session and profile=p_profile
    and request_id=p_request and operation=p_operation and context_tag=p_context and deadline_ms=p_deadline
    and deadline_ms>floor(extract(epoch from pg_catalog.clock_timestamp())*1000)::bigint
    and redeemed=(p_op='confirm') and not revoked) into permitted;
 else return jsonb_build_object('ok',false);
 end if;
 return jsonb_build_object('ok',permitted);
end $$;
revoke all on function public.sho_reply_grant_v1(text,uuid,uuid,text,uuid,text,bigint,text,uuid) from public,anon,authenticated;
grant execute on function public.sho_reply_grant_v1(text,uuid,uuid,text,uuid,text,bigint,text,uuid) to service_role;
commit;
