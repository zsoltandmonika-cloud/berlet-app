\set ON_ERROR_STOP on
begin;
-- Synthetic owners and projects only. No Supabase account or real data.
set local role service_role;
insert into sho_mc_private.projects(id,owner_id,name) values
 ('10000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001','Synthetic A'),
 ('10000000-0000-4000-8000-000000000002','20000000-0000-4000-8000-000000000002','Synthetic B');
do $$
declare
 o uuid:='20000000-0000-4000-8000-000000000001';
 other uuid:='20000000-0000-4000-8000-000000000002';
 p uuid:='10000000-0000-4000-8000-000000000001';
 m uuid:='30000000-0000-4000-8000-000000000001';
 c text;
begin
 c:=jsonb_build_object('projectId',p::text,'missionId',m::text,'extraBudgetHuf',0,'acceptanceCriteria','Synthetic')::text;
 insert into sho_mc_private.missions(id,owner_id,project_id,scope,canonical) values(m,o,p,c::jsonb,c);
 begin
  insert into sho_mc_private.missions(id,owner_id,project_id,scope,canonical)
  values('30000000-0000-4000-8000-000000000002',o,p,jsonb_build_object('projectId',null,'missionId','30000000-0000-4000-8000-000000000002','extraBudgetHuf',0),jsonb_build_object('projectId',null,'missionId','30000000-0000-4000-8000-000000000002','extraBudgetHuf',0)::text);
  raise exception 'null project binding accepted';
 exception when check_violation then null;
 end;
 if sho_mc_private.approve(other,m,0,c) then raise exception 'cross-owner approve'; end if;
 if sho_mc_private.approve(o,m,0,'{}') then raise exception 'wrong canonical'; end if;
 if not sho_mc_private.approve(o,m,0,c) then raise exception 'approve failed'; end if;
 if sho_mc_private.approve(o,m,1,c) then raise exception 'reapproval'; end if;
 if sho_mc_private.stop(o,m,0) then raise exception 'stale version'; end if;
 if sho_mc_private.stop(other,m,1) then raise exception 'cross-owner stop'; end if;
 if not sho_mc_private.append_message(o,m,0,'change_request','both','Synthetic change') then raise exception 'message failed'; end if;
 if sho_mc_private.append_message(other,m,1,'message','both','Cross owner') then raise exception 'cross-owner message'; end if;
 if sho_mc_private.append_message(o,m,0,'message','both','Stale') then raise exception 'stale chat'; end if;
 begin
  perform sho_mc_private.append_message(o,m,1,'execute','both','Invalid');
  raise exception 'invalid kind accepted';
 exception when check_violation then null;
 end;
 if (select chat_version from sho_mc_private.missions where id=m)<>1 then raise exception 'failed chat not atomic'; end if;
 if not sho_mc_private.stop(o,m,1) then raise exception 'stop failed'; end if;
 if sho_mc_private.stop(o,m,2) then raise exception 'terminal stop accepted'; end if;
 if (select count(*) from sho_mc_private.events where mission_id=m)<>2 then raise exception 'ledger mismatch'; end if;
 if (select state from sho_mc_private.missions where id=m)<>'stopped' then raise exception 'state mismatch'; end if;
 if (select canonical from sho_mc_private.missions where id=m)<>c then raise exception 'scope changed'; end if;
 begin
  update sho_mc_private.missions set canonical='{}' where id=m;
  raise exception 'scope update permitted';
 exception when insufficient_privilege then null;
 end;
 begin
  delete from sho_mc_private.events where mission_id=m;
  raise exception 'ledger deletion permitted';
 exception when insufficient_privilege then null;
 end;
end $$;
reset role;
do $$
begin
 if has_schema_privilege('anon','sho_mc_private','USAGE') or has_schema_privilege('authenticated','sho_mc_private','USAGE') then raise exception 'public schema access'; end if;
 if has_table_privilege('anon','sho_mc_private.missions','SELECT') or has_table_privilege('authenticated','sho_mc_private.missions','SELECT') then raise exception 'public table access'; end if;
 if has_function_privilege('authenticated','sho_mc_private.approve(uuid,uuid,bigint,text)','EXECUTE') then raise exception 'public function access'; end if;
 if not (select bool_and(relrowsecurity) from pg_class where relnamespace='sho_mc_private'::regnamespace and relkind='r') then raise exception 'RLS missing'; end if;
end $$;
rollback;
select 'PASS: private schema, owner isolation, exact approval, CAS, rollback on invalid message, append-only ledger, no client grants' as result;
