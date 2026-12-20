begin;
insert into sho_mc_realtime_private.owners(owner_id,enabled) values ('00000000-0000-4000-8000-000000000101',true),('00000000-0000-4000-8000-000000000102',true);
insert into sho_mc_realtime_private.chat_channels(owner_id,mission_id) values ('00000000-0000-4000-8000-000000000101','MC-002');
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000101',true);
set local role authenticated;
do $$ begin
 if (select count(*) from public.sho_mc_chat_readiness('MC-002') where accepting is false)<>1 then raise exception 'CLOSED_GATE_UNVERIFIED';end if;
 if exists(select 1 from public.sho_mc_chat_readiness('MC-003')) then raise exception 'CROSS_MISSION_READINESS';end if;
end $$;
reset role;
update sho_mc_realtime_private.chat_channels set accepting_messages=true,worker_ready_until=clock_timestamp()+interval '5 minutes';
set local role authenticated;
do $$ begin if (select count(*) from public.sho_mc_chat_readiness('MC-002') where accepting is true and ready_until>server_now)<>1 then raise exception 'READINESS_FAILED';end if;end $$;
reset role;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000102',true);
set local role authenticated;
do $$ begin if exists(select 1 from public.sho_mc_chat_readiness('MC-002')) then raise exception 'CROSS_OWNER_READINESS';end if;end $$;
reset role;
set local role anon;
do $$ begin
 begin perform * from public.sho_mc_chat_readiness('MC-002');raise exception 'ANON_RPC_ALLOWED';exception when insufficient_privilege then null;end;
end $$;
reset role;
do $$ begin if not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and tablename='sho_mc_chat_messages') then raise exception 'MISSING_PUBLICATION';end if;end $$;
rollback;
