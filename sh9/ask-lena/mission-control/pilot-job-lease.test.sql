\set ON_ERROR_STOP on
begin;
set local role service_role;
do $$
declare
 o uuid:='20000000-0000-4000-8000-000000000101';
 other uuid:='20000000-0000-4000-8000-000000000102';
 j uuid:='30000000-0000-4000-8000-000000000101';
 j2 uuid:='30000000-0000-4000-8000-000000000102';
 b text:=repeat('a',40); c text:=repeat('b',40); token uuid;
begin
 insert into sho_mc_realtime_private.owners(owner_id) values(o),(other);
 insert into sho_mc_realtime_private.pilot_jobs(owner_id,job_id,task_key,base_sha) values(o,j,'root-qa',b);
 if sho_mc_realtime_private.pilot_claim(other,j,b,60) is not null then raise exception 'cross-owner claim'; end if;
 if sho_mc_realtime_private.pilot_claim(o,j,c,60) is not null then raise exception 'stale base claim'; end if;
 if sho_mc_realtime_private.pilot_claim(o,j,b,901) is not null then raise exception 'invalid duration'; end if;
 token:=sho_mc_realtime_private.pilot_claim(o,j,b,60);
 if token is null then raise exception 'claim failed'; end if;
 if sho_mc_realtime_private.pilot_claim(o,j,b,60) is not null then raise exception 'duplicate dispatch'; end if;
 begin
  insert into sho_mc_realtime_private.pilot_jobs(owner_id,job_id,task_key,base_sha) values(o,j2,'next-step',c);
  raise exception 'multiple open jobs';
 exception when unique_violation then null;
 end;
 if sho_mc_realtime_private.pilot_finish(other,j,token,c,42,'pass') then raise exception 'cross-owner receipt'; end if;
 if sho_mc_realtime_private.pilot_finish(o,j,gen_random_uuid(),c,42,'pass') then raise exception 'wrong token'; end if;
 if sho_mc_realtime_private.pilot_finish(o,j,token,b,42,'pass') then raise exception 'no code change'; end if;
 if sho_mc_realtime_private.pilot_finish(o,j,token,c,0,'pass') then raise exception 'missing CI proof'; end if;
 if not sho_mc_realtime_private.pilot_finish(o,j,token,c,42,'pass') then raise exception 'receipt failed'; end if;
 if not sho_mc_realtime_private.pilot_finish(o,j,token,c,42,'pass') then raise exception 'idempotent receipt failed'; end if;
 if sho_mc_realtime_private.pilot_finish(o,j,token,c,43,'pass') then raise exception 'conflicting receipt'; end if;
 insert into sho_mc_realtime_private.pilot_jobs(owner_id,job_id,task_key,base_sha) values(o,j2,'next-step',c);
 token:=sho_mc_realtime_private.pilot_claim(o,j2,c,60);
 if token is null then raise exception 'next claim failed'; end if;
 -- Fixture-only simulate passage of time without sleeping. Production caller must
 -- never set timestamps directly; service_role is a trusted backend, not a client.
 update sho_mc_realtime_private.pilot_jobs set claimed_at=clock_timestamp()-interval '61 seconds',expires_at=clock_timestamp()-interval '1 second' where owner_id=o and job_id=j2;
 if sho_mc_realtime_private.pilot_finish(o,j2,token,repeat('c',40),43,'pass') then raise exception 'expired receipt accepted'; end if;
 if (select state from sho_mc_realtime_private.pilot_jobs where owner_id=o and job_id=j2)<>'uncertain' then raise exception 'uncertain state missing'; end if;
 if sho_mc_realtime_private.pilot_claim(o,j2,c,60) is not null then raise exception 'unsafe replay'; end if;
 begin
  insert into sho_mc_realtime_private.pilot_jobs(owner_id,job_id,task_key,base_sha) values(o,gen_random_uuid(),'third',c);
  raise exception 'uncertainty did not block next job';
 exception when unique_violation then null;
 end;
 begin
  update sho_mc_realtime_private.pilot_jobs set base_sha=c where owner_id=o and job_id=j;
  raise exception 'mutable base accepted';
 exception when insufficient_privilege then null;
 end;
end $$;
reset role;
do $$
begin
 if has_table_privilege('authenticated','sho_mc_realtime_private.pilot_jobs','SELECT') or has_table_privilege('anon','sho_mc_realtime_private.pilot_jobs','SELECT') then raise exception 'client reads'; end if;
 if has_function_privilege('authenticated','sho_mc_realtime_private.pilot_claim(uuid,uuid,text,integer)','EXECUTE') or has_function_privilege('anon','sho_mc_realtime_private.pilot_finish(uuid,uuid,uuid,text,bigint,text)','EXECUTE') then raise exception 'client execution'; end if;
 if not (select relrowsecurity from pg_class where oid='sho_mc_realtime_private.pilot_jobs'::regclass) then raise exception 'RLS missing'; end if;
end $$;
rollback;
select 'PASS: owner isolation, exact base, exclusive claim, idempotent receipt, stale/expired rejection, uncertainty blocks replay, no client grants' as result;
