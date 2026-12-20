-- Synthetic fixtures only, disposable postgres. No production identities.
insert into sho_mc_realtime_private.owners(owner_id) values
 ('00000000-0000-4000-8000-000000000001'),('00000000-0000-4000-8000-000000000002');
set role service_role;
do $$
declare a uuid:='00000000-0000-4000-8000-000000000001';
 b uuid:='00000000-0000-4000-8000-000000000002';
 k uuid:='00000000-0000-4000-8000-000000000011';
 sha text:=repeat('a',40); s jsonb;
begin
 s:=jsonb_build_object('id','MC-002','evidence',sha);
 if sho_mc_realtime_private.append_event(a,'MC-002',k,'snapshot',sha,s)<>1 then raise exception 'first revision';end if;
 if sho_mc_realtime_private.append_event(a,'MC-002',k,'snapshot',sha,s)<>1 then raise exception 'idempotency';end if;
 if sho_mc_realtime_private.append_event(a,'MC-002','00000000-0000-4000-8000-000000000012','commit',sha,s)<>2 then raise exception 'next revision';end if;
 if sho_mc_realtime_private.append_event(b,'MC-002',k,'snapshot',sha,s)<>1 then raise exception 'owner isolation';end if;
 begin
  perform sho_mc_realtime_private.append_event(a,'MC-002',k,'commit',sha,s);
  raise exception 'idempotency conflict accepted';
 exception when raise_exception then
  if sqlerrm<>'MC_IDEMPOTENCY_CONFLICT' then raise;end if;
 end;
 begin
  perform sho_mc_realtime_private.append_event(a,'MC-003','00000000-0000-4000-8000-000000000013','commit',sha,s);
  raise exception 'wrong mission accepted';
 exception when check_violation then null;end;
end $$;
reset role;
set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',false);
do $$ begin
 if (select count(*) from public.sho_mc_realtime_events)<>2 then raise exception 'RLS owner A';end if;
 if exists(select 1 from public.sho_mc_realtime_events where owner_id='00000000-0000-4000-8000-000000000002') then raise exception 'owner B leaked';end if;
 if has_table_privilege('authenticated','public.sho_mc_realtime_events','INSERT') then raise exception 'client write enabled';end if;
 if has_function_privilege('authenticated','sho_mc_realtime_private.append_event(uuid,text,uuid,text,text,jsonb)','EXECUTE') then raise exception 'client writer exposed';end if;
end $$;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000002',false);
do $$ begin if (select count(*) from public.sho_mc_realtime_events)<>1 then raise exception 'RLS owner B';end if;end $$;
reset role;
update sho_mc_realtime_private.owners set enabled=false where owner_id='00000000-0000-4000-8000-000000000002';
set role authenticated;
do $$ begin if exists(select 1 from public.sho_mc_realtime_events) then raise exception 'revoked member leaked';end if;end $$;
reset role;
do $$ begin
 if has_table_privilege('anon','public.sho_mc_realtime_events','SELECT') then raise exception 'anon read';end if;
 if not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='sho_mc_realtime_events') then raise exception 'publication absent';end if;
end $$;
