-- Scheduled MC-002 worker: durable claim/receipt candidate, disposable QA only.
-- A trusted scheduler must verify owner, exact branch HEAD, scope, zero cost and
-- independent GitHub Actions evidence. This database cannot fence a remote GitHub
-- write, verify CI itself, or authorize a continuous executor. Never auto-reclaim
-- uncertain work; reconcile the remote repository before any further dispatch.
begin;
create table sho_mc_realtime_private.pilot_jobs (
 owner_id uuid not null references sho_mc_realtime_private.owners(owner_id),
 job_id uuid not null,
 task_key text not null check(task_key ~ '^[a-z0-9][a-z0-9_-]{0,79}$'),
 base_sha text not null check(base_sha ~ '^[0-9a-f]{40}$'),
 state text not null default 'queued' check(state in ('queued','claimed','uncertain','pass','fail')),
 created_at timestamptz not null default clock_timestamp(),
 claim_token uuid,
 claimed_at timestamptz,
 expires_at timestamptz,
 finished_at timestamptz,
 candidate_sha text check(candidate_sha ~ '^[0-9a-f]{40}$' and candidate_sha<>base_sha),
 ci_run bigint check(ci_run>0),
 primary key(owner_id,job_id),
 unique(owner_id,task_key),
 check(
  (state='queued' and claim_token is null and claimed_at is null and expires_at is null and finished_at is null and candidate_sha is null and ci_run is null)
  or
  (state in ('claimed','uncertain') and claim_token is not null and claimed_at is not null and expires_at is not null and expires_at>claimed_at and finished_at is null and candidate_sha is null and ci_run is null)
  or
  (state in ('pass','fail') and claim_token is not null and claimed_at is not null and expires_at is not null and expires_at>claimed_at and finished_at is not null and finished_at>=claimed_at and finished_at<expires_at and candidate_sha is not null and ci_run is not null)
 )
);
-- Only one unresolved task per owner. Uncertainty deliberately blocks more work.
create unique index pilot_one_open_job on sho_mc_realtime_private.pilot_jobs(owner_id)
 where state in ('queued','claimed','uncertain');
alter table sho_mc_realtime_private.pilot_jobs enable row level security;
revoke all on sho_mc_realtime_private.pilot_jobs from public,anon,authenticated;
grant select,insert(owner_id,job_id,task_key,base_sha),update(state,claim_token,claimed_at,expires_at,finished_at,candidate_sha,ci_run) on sho_mc_realtime_private.pilot_jobs to service_role;
-- Both functions serialize against the same enabled owner and use DB clock,
-- not a client time. The branch is fixed by the trusted MC-002 adapter.
create function sho_mc_realtime_private.pilot_claim(p_owner uuid,p_job uuid,p_base text,p_seconds integer)
returns uuid language plpgsql security invoker set search_path='' as $$
declare token uuid; t timestamptz;
begin
 if p_seconds is null or p_seconds<30 or p_seconds>900 then return null; end if;
 perform 1 from sho_mc_realtime_private.owners where owner_id=p_owner and enabled for update;
 if not found then return null; end if;
 t:=pg_catalog.clock_timestamp();
 update sho_mc_realtime_private.pilot_jobs set state='uncertain'
 where owner_id=p_owner and state='claimed' and expires_at<=t;
 token:=pg_catalog.gen_random_uuid();
 update sho_mc_realtime_private.pilot_jobs
 set state='claimed',claim_token=token,claimed_at=t,expires_at=t+pg_catalog.make_interval(secs=>p_seconds)
 where owner_id=p_owner and job_id=p_job and base_sha=p_base and state='queued';
 if not found then return null; end if;
 return token;
end $$;
create function sho_mc_realtime_private.pilot_finish(p_owner uuid,p_job uuid,p_token uuid,p_candidate text,p_ci_run bigint,p_result text)
returns boolean language plpgsql security invoker set search_path='' as $$
declare j sho_mc_realtime_private.pilot_jobs%rowtype; t timestamptz;
begin
 if p_result is null or p_result not in ('pass','fail') or p_candidate is null or p_candidate !~ '^[0-9a-f]{40}$' or p_ci_run is null or p_ci_run<=0 or p_token is null then return false; end if;
 perform 1 from sho_mc_realtime_private.owners where owner_id=p_owner and enabled for update;
 if not found then return false; end if;
 select * into j from sho_mc_realtime_private.pilot_jobs where owner_id=p_owner and job_id=p_job for update;
 if not found or j.claim_token is distinct from p_token or j.base_sha=p_candidate then return false; end if;
 if j.state in ('pass','fail') then
  return j.state=p_result and j.candidate_sha=p_candidate and j.ci_run=p_ci_run;
 end if;
 if j.state<>'claimed' then return false; end if;
 t:=pg_catalog.clock_timestamp();
 if t>=j.expires_at then
  update sho_mc_realtime_private.pilot_jobs set state='uncertain' where owner_id=p_owner and job_id=p_job;
  return false;
 end if;
 update sho_mc_realtime_private.pilot_jobs set state=p_result,finished_at=t,candidate_sha=p_candidate,ci_run=p_ci_run where owner_id=p_owner and job_id=p_job;
 return true;
end $$;
revoke all on function sho_mc_realtime_private.pilot_claim(uuid,uuid,text,integer),sho_mc_realtime_private.pilot_finish(uuid,uuid,uuid,text,bigint,text) from public,anon,authenticated;
grant execute on function sho_mc_realtime_private.pilot_claim(uuid,uuid,text,integer),sho_mc_realtime_private.pilot_finish(uuid,uuid,uuid,text,bigint,text) to service_role;
commit;
