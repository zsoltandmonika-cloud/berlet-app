-- CR-023 private Mission Control Chat foundation. Disposable QA first.
-- No native ChatGPT history, no production activation, no existing health tables changed.
begin;
create table sho_mc_realtime_private.chat_channels (
 owner_id uuid not null references sho_mc_realtime_private.owners(owner_id),
 mission_id text not null check(mission_id in ('MC-001','MC-002','MC-003')),
 accepting_messages boolean not null default false,
 worker_ready_until timestamptz,
 primary key(owner_id,mission_id),
 check(not accepting_messages or worker_ready_until is not null)
);
alter table sho_mc_realtime_private.chat_channels enable row level security;
revoke all on sho_mc_realtime_private.chat_channels from public,anon,authenticated,service_role;
grant select on sho_mc_realtime_private.chat_channels to authenticated;
grant select,insert,update on sho_mc_realtime_private.chat_channels to service_role;
create policy mc_chat_channel_owner on sho_mc_realtime_private.chat_channels for select to authenticated
 using (owner_id=(select auth.uid()) and exists(select 1 from sho_mc_realtime_private.owners o where o.owner_id=chat_channels.owner_id and o.enabled));
create table public.sho_mc_chat_messages (
 owner_id uuid not null default auth.uid(),
 mission_id text not null,
 message_id uuid not null,
 sender text not null default 'user' check(sender in ('user','assistant','error')),
 body text not null check(char_length(btrim(body)) between 1 and 4000 and octet_length(body)<=16000),
 reply_to uuid,
 created_at timestamptz not null default clock_timestamp(),
 primary key(owner_id,mission_id,message_id),
 foreign key(owner_id,mission_id) references sho_mc_realtime_private.chat_channels(owner_id,mission_id),
 foreign key(owner_id,mission_id,reply_to) references public.sho_mc_chat_messages(owner_id,mission_id,message_id),
 check((sender='user' and reply_to is null) or (sender in ('assistant','error') and reply_to is not null)),
 unique(owner_id,mission_id,reply_to)
);
create index mc_chat_history_idx on public.sho_mc_chat_messages(owner_id,mission_id,created_at,message_id);
alter table public.sho_mc_chat_messages enable row level security;
revoke all on public.sho_mc_chat_messages from public,anon,authenticated,service_role;
grant select on public.sho_mc_chat_messages to authenticated,service_role;
grant insert(mission_id,message_id,body) on public.sho_mc_chat_messages to authenticated;
grant insert on public.sho_mc_chat_messages to service_role;
create policy mc_chat_read on public.sho_mc_chat_messages for select to authenticated
 using (owner_id=(select auth.uid()) and exists(select 1 from sho_mc_realtime_private.chat_channels c where c.owner_id=sho_mc_chat_messages.owner_id and c.mission_id=sho_mc_chat_messages.mission_id));
create policy mc_chat_send on public.sho_mc_chat_messages for insert to authenticated
 with check(owner_id=(select auth.uid()) and sender='user' and reply_to is null and exists(
 select 1 from sho_mc_realtime_private.chat_channels c where c.owner_id=sho_mc_chat_messages.owner_id and c.mission_id=sho_mc_chat_messages.mission_id and c.accepting_messages and c.worker_ready_until>clock_timestamp()));
-- Serialize each owner's sends; rate limit all missions together. Database timestamps are authoritative.
create function sho_mc_realtime_private.guard_chat_insert() returns trigger
 language plpgsql security invoker set search_path='' as $$
begin
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('mc-chat:'||new.owner_id::text,0));
 new.created_at=clock_timestamp();
 if not exists(select 1 from sho_mc_realtime_private.owners o where o.owner_id=new.owner_id and o.enabled) then raise exception 'MC_CHAT_OWNER_DISABLED';end if;
 if new.sender='user' then
  if not exists(select 1 from sho_mc_realtime_private.chat_channels c where c.owner_id=new.owner_id and c.mission_id=new.mission_id and c.accepting_messages and c.worker_ready_until>clock_timestamp()) then raise exception 'MC_CHAT_NOT_READY';end if;
  if (select count(*) from public.sho_mc_chat_messages m where m.owner_id=new.owner_id and m.sender='user' and m.created_at>clock_timestamp()-interval '1 minute')>=4 then raise exception 'MC_CHAT_RATE_LIMIT';end if;
  if (select count(*) from public.sho_mc_chat_messages m where m.owner_id=new.owner_id and m.sender='user' and m.created_at>clock_timestamp()-interval '24 hours')>=60 then raise exception 'MC_CHAT_DAILY_LIMIT';end if;
  if (select count(*) from public.sho_mc_chat_messages m where m.owner_id=new.owner_id and m.sender='user' and not exists(select 1 from public.sho_mc_chat_messages r where r.owner_id=m.owner_id and r.mission_id=m.mission_id and r.reply_to=m.message_id))>=8 then raise exception 'MC_CHAT_QUEUE_FULL';end if;
 else
  if not exists(select 1 from public.sho_mc_chat_messages m where m.owner_id=new.owner_id and m.mission_id=new.mission_id and m.message_id=new.reply_to and m.sender='user') then raise exception 'MC_CHAT_INVALID_REPLY';end if;
 end if;
 return new;
end $$;
revoke all on function sho_mc_realtime_private.guard_chat_insert() from public,anon,authenticated;
grant execute on function sho_mc_realtime_private.guard_chat_insert() to service_role;
create trigger mc_chat_insert_guard before insert on public.sho_mc_chat_messages for each row execute function sho_mc_realtime_private.guard_chat_insert();
-- No Realtime publication or owner/channel activation in foundation migration.
commit;
