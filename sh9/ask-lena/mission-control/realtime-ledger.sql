-- R3a candidate: disposable QA first. Never apply to HealthHub-Core before
-- independent security QA, explicit owner mapping and cost/quota verification.
-- No health tables, chat content, credentials, or public/anon read policy.
begin;
create schema sho_mc_realtime_private;
revoke all on schema sho_mc_realtime_private from public, anon, authenticated;
grant usage on schema sho_mc_realtime_private to authenticated, service_role;
create table sho_mc_realtime_private.owners (
 owner_id uuid primary key,
 enabled boolean not null default true
);
alter table sho_mc_realtime_private.owners enable row level security;
revoke all on sho_mc_realtime_private.owners from public,anon,authenticated;
grant select on sho_mc_realtime_private.owners to authenticated;
grant select,insert,update on sho_mc_realtime_private.owners to service_role;
create policy mc_owner_self on sho_mc_realtime_private.owners for select to authenticated
 using (owner_id=(select auth.uid()) and enabled);

create table public.sho_mc_realtime_events (
 owner_id uuid not null references sho_mc_realtime_private.owners(owner_id),
 mission_id text not null check(mission_id ~ '^MC-[0-9]{3,6}$'),
 revision bigint not null check(revision between 1 and 9007199254740991),
 event_key uuid not null,
 kind text not null check(kind in ('worker-start','worker-end','commit','qa-queued','qa-running','qa-pass','qa-fail','deploy-queued','deployed','production-verified','blocked','waiting','snapshot')),
 recorded_at timestamptz not null default clock_timestamp(),
 evidence_sha text not null check(evidence_sha ~ '^[0-9a-f]{40}$'),
 snapshot jsonb not null check(jsonb_typeof(snapshot)='object' and octet_length(snapshot::text)<=64000 and (snapshot->>'id') is not distinct from mission_id and (snapshot->>'evidence') is not distinct from evidence_sha),
 primary key(owner_id,mission_id,revision),
 unique(owner_id,event_key)
);
alter table public.sho_mc_realtime_events enable row level security;
revoke all on public.sho_mc_realtime_events from public,anon,authenticated;
grant select on public.sho_mc_realtime_events to authenticated;
grant select,insert on public.sho_mc_realtime_events to service_role;
create policy mc_realtime_owner_read on public.sho_mc_realtime_events for select to authenticated
 using (owner_id=(select auth.uid()) and exists(select 1 from sho_mc_realtime_private.owners o where o.owner_id=sho_mc_realtime_events.owner_id and o.enabled));
-- Trusted writer only; not a public RPC. One owner lock serializes revisions
-- and idempotency across missions. Never pass caller-supplied identity unchecked.
create function sho_mc_realtime_private.append_event(p_owner uuid,p_mission text,p_key uuid,p_kind text,p_sha text,p_snapshot jsonb)
returns bigint language plpgsql security invoker set search_path='' as $$
declare v bigint; prior public.sho_mc_realtime_events%rowtype;
begin
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_owner::text,0));
 if not exists(select 1 from sho_mc_realtime_private.owners where owner_id=p_owner and enabled) then raise exception 'MC_OWNER_NOT_ENABLED'; end if;
 select * into prior from public.sho_mc_realtime_events where owner_id=p_owner and event_key=p_key;
 if found then
  if prior.mission_id is distinct from p_mission or prior.kind is distinct from p_kind or prior.evidence_sha is distinct from p_sha or prior.snapshot is distinct from p_snapshot then
   raise exception 'MC_IDEMPOTENCY_CONFLICT';
  end if;
  return prior.revision;
 end if;
 select coalesce(max(revision),0)+1 into v from public.sho_mc_realtime_events where owner_id=p_owner and mission_id=p_mission;
 insert into public.sho_mc_realtime_events(owner_id,mission_id,revision,event_key,kind,evidence_sha,snapshot)
 values(p_owner,p_mission,v,p_key,p_kind,p_sha,p_snapshot);
 return v;
end $$;
revoke all on function sho_mc_realtime_private.append_event(uuid,text,uuid,text,text,jsonb) from public,anon,authenticated;
grant execute on function sho_mc_realtime_private.append_event(uuid,text,uuid,text,text,jsonb) to service_role;
alter publication supabase_realtime add table public.sho_mc_realtime_events;
commit;
