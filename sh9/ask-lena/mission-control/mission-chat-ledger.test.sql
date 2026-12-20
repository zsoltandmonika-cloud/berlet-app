-- Synthetic disposable QA only. No private real account data.
begin;
insert into sho_mc_realtime_private.owners(owner_id,enabled) values
 ('00000000-0000-4000-8000-000000000101',true),
 ('00000000-0000-4000-8000-000000000102',true);
insert into sho_mc_realtime_private.chat_channels(owner_id,mission_id) values
 ('00000000-0000-4000-8000-000000000101','MC-002'),
 ('00000000-0000-4000-8000-000000000101','MC-003'),
 ('00000000-0000-4000-8000-000000000102','MC-002');
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000101',true);
set local role authenticated;
do $$ begin
 begin
  insert into public.sho_mc_chat_messages(mission_id,message_id,body) values ('MC-002','00000000-0000-4000-8000-000000000201','synthetic closed send');
  raise exception 'CLOSED_GATE_BYPASS';
 exception when raise_exception then if sqlerrm<>'MC_CHAT_NOT_READY' then raise; end if;
 when insufficient_privilege then null;
 end;
end $$;
reset role;
update sho_mc_realtime_private.chat_channels set accepting_messages=true,worker_ready_until=clock_timestamp()+interval '10 minutes' where owner_id='00000000-0000-4000-8000-000000000101' and mission_id='MC-002';
set local role authenticated;
insert into public.sho_mc_chat_messages(mission_id,message_id,body) values ('MC-002','00000000-0000-4000-8000-000000000201','synthetic user question');
do $$ begin
 if (select count(*) from public.sho_mc_chat_messages)<>1 then raise exception 'OWNER_READ_FAILED';end if;
 begin
  insert into public.sho_mc_chat_messages(mission_id,message_id,body,sender,reply_to) values ('MC-002','00000000-0000-4000-8000-000000000202','forged answer','assistant','00000000-0000-4000-8000-000000000201');
  raise exception 'FORGED_REPLY_ACCEPTED';
 exception when insufficient_privilege then null;end;
 begin
  insert into public.sho_mc_chat_messages(mission_id,message_id,body) values ('MC-003','00000000-0000-4000-8000-000000000203','other mission disabled');
  raise exception 'DISABLED_MISSION_ACCEPTED';
 exception when raise_exception then if sqlerrm<>'MC_CHAT_NOT_READY' then raise; end if;
 when insufficient_privilege then null;end;
 begin
  update public.sho_mc_chat_messages set body='changed';raise exception 'UPDATE_ALLOWED';
 exception when insufficient_privilege then null;end;
end $$;
reset role;
set local role service_role;
insert into public.sho_mc_chat_messages(owner_id,mission_id,message_id,sender,body,reply_to) values ('00000000-0000-4000-8000-000000000101','MC-002','00000000-0000-4000-8000-000000000202','assistant','synthetic reply','00000000-0000-4000-8000-000000000201');
do $$ begin
 begin
  insert into public.sho_mc_chat_messages(owner_id,mission_id,message_id,sender,body,reply_to) values ('00000000-0000-4000-8000-000000000101','MC-002','00000000-0000-4000-8000-000000000204','assistant','duplicate reply','00000000-0000-4000-8000-000000000201');
  raise exception 'DUPLICATE_REPLY_ACCEPTED';
 exception when unique_violation then null;end;
 begin
  insert into public.sho_mc_chat_messages(owner_id,mission_id,message_id,sender,body,reply_to) values ('00000000-0000-4000-8000-000000000101','MC-003','00000000-0000-4000-8000-000000000204','assistant','cross mission reply','00000000-0000-4000-8000-000000000201');
  raise exception 'CROSS_MISSION_ACCEPTED';
 exception when raise_exception then if sqlerrm<>'MC_CHAT_INVALID_REPLY' then raise;end if;
 when foreign_key_violation then null;end;
end $$;
reset role;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000102',true);
set local role authenticated;
do $$ begin if exists(select 1 from public.sho_mc_chat_messages) then raise exception 'CROSS_OWNER_LEAK';end if;end $$;
reset role;
set local role anon;
do $$ begin
 begin perform count(*) from public.sho_mc_chat_messages;raise exception 'ANON_READ_ALLOWED';
 exception when insufficient_privilege then null;end;
end $$;
reset role;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000101',true);
update sho_mc_realtime_private.chat_channels set worker_ready_until=clock_timestamp()-interval '1 second' where owner_id='00000000-0000-4000-8000-000000000101' and mission_id='MC-002';
set local role authenticated;
do $$ begin
 if (select count(*) from public.sho_mc_chat_messages)<>2 then raise exception 'HISTORY_LOST';end if;
 begin
  insert into public.sho_mc_chat_messages(mission_id,message_id,body) values ('MC-002','00000000-0000-4000-8000-000000000205','stale worker');
  raise exception 'STALE_WORKER_ACCEPTED';
 exception when raise_exception then if sqlerrm<>'MC_CHAT_NOT_READY' then raise;end if;
 when insufficient_privilege then null;end;
end $$;
reset role;
rollback;
