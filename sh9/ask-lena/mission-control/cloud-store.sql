-- Cloud persistence candidate; review and test in a disposable database only.
-- No public schema changes; do NOT apply to HealthHub-Core before independent QA.
-- The caller is a trusted backend, never a browser. owner UUID must be derived
-- from verified server-side identity; caller-provided identity is not authorization.
begin;
create schema sho_mc_private;
revoke all on schema sho_mc_private from public, anon, authenticated;
grant usage on schema sho_mc_private to service_role;
create table sho_mc_private.projects (
 id uuid primary key default gen_random_uuid(),
 owner_id uuid not null,
 name text not null check (length(btrim(name)) between 1 and 160),
 created_at timestamptz not null default clock_timestamp(),
 unique (owner_id,id),
 unique (owner_id,name)
);
create table sho_mc_private.missions (
 id uuid primary key default gen_random_uuid(),
 owner_id uuid not null,
 project_id uuid not null,
 scope jsonb not null,
 canonical text not null check (octet_length(canonical)<=262144),
 created_at timestamptz not null default clock_timestamp(),
 approved_at timestamptz,
 approval_id uuid unique,
 state text not null default 'queued' check (state in ('queued','stopped')),
 version bigint not null default 0 check (version>=0),
 chat_version bigint not null default 0 check (chat_version>=0),
 foreign key (owner_id,project_id) references sho_mc_private.projects(owner_id,id),
 unique(owner_id,id),
 check (jsonb_typeof(scope)='object' and scope=canonical::jsonb),
 check (scope ? 'extraBudgetHuf' and scope->'extraBudgetHuf'='0'::jsonb),
 check (scope ? 'projectId' and (scope->>'projectId') is not distinct from project_id::text),
 check (scope ? 'missionId' and (scope->>'missionId') is not distinct from id::text),
 check ((approved_at is null)=(approval_id is null))
);
create table sho_mc_private.events (
 owner_id uuid not null, mission_id uuid not null,
 version bigint not null check(version>0),
 event_id uuid not null default gen_random_uuid() unique,
 kind text not null check(kind in ('approved','stopped')),
 at timestamptz not null,
 primary key(mission_id,version),
 foreign key(owner_id,mission_id) references sho_mc_private.missions(owner_id,id)
);
create table sho_mc_private.messages (
 owner_id uuid not null, mission_id uuid not null,
 version bigint not null check(version>0),
 message_id uuid not null default gen_random_uuid() unique,
 kind text not null check(kind in ('message','decision','change_request')),
 target text not null check(target in ('lena','lilli','both')),
 body text not null check(length(btrim(body)) between 1 and 8000),
 at timestamptz not null,
 scope_effect text not null default 'none' check(scope_effect='none'),
 execution_effect text not null default 'none' check(execution_effect='none'),
 primary key(mission_id,version),
 foreign key(owner_id,mission_id) references sho_mc_private.missions(owner_id,id)
);
alter table sho_mc_private.projects enable row level security;
alter table sho_mc_private.missions enable row level security;
alter table sho_mc_private.events enable row level security;
alter table sho_mc_private.messages enable row level security;
revoke all on all tables in schema sho_mc_private from public,anon,authenticated;
grant select,insert on sho_mc_private.projects,sho_mc_private.missions,sho_mc_private.events,sho_mc_private.messages to service_role;
grant update(approved_at,approval_id,state,version,chat_version) on sho_mc_private.missions to service_role;
-- Exact canonical approval, owner filter, optimistic version and ledger insertion
-- are in one transaction. No runtime execution endpoints are provided.
create function sho_mc_private.approve(p_owner uuid,p_mission uuid,p_expected bigint,p_canonical text)
returns boolean language plpgsql security invoker set search_path='' as $$
declare v bigint; t timestamptz:=clock_timestamp();
begin
 update sho_mc_private.missions
 set approved_at=t,approval_id=gen_random_uuid(),version=version+1
 where owner_id=p_owner and id=p_mission and version=p_expected
 and approved_at is null and state='queued' and canonical=p_canonical
 returning version into v;
 if not found then return false; end if;
 insert into sho_mc_private.events(owner_id,mission_id,version,kind,at) values(p_owner,p_mission,v,'approved',t);
 return true;
end $$;
create function sho_mc_private.stop(p_owner uuid,p_mission uuid,p_expected bigint)
returns boolean language plpgsql security invoker set search_path='' as $$
declare v bigint; t timestamptz:=clock_timestamp();
begin
 update sho_mc_private.missions set state='stopped',version=version+1
 where owner_id=p_owner and id=p_mission and version=p_expected and state='queued'
 returning version into v;
 if not found then return false; end if;
 insert into sho_mc_private.events(owner_id,mission_id,version,kind,at) values(p_owner,p_mission,v,'stopped',t);
 return true;
end $$;
create function sho_mc_private.append_message(p_owner uuid,p_mission uuid,p_expected bigint,p_kind text,p_target text,p_body text)
returns boolean language plpgsql security invoker set search_path='' as $$
declare v bigint; t timestamptz:=clock_timestamp();
begin
 update sho_mc_private.missions set chat_version=chat_version+1
 where owner_id=p_owner and id=p_mission and chat_version=p_expected
 returning chat_version into v;
 if not found then return false; end if;
 insert into sho_mc_private.messages(owner_id,mission_id,version,kind,target,body,at) values(p_owner,p_mission,v,p_kind,p_target,p_body,t);
 return true;
end $$;
revoke all on all functions in schema sho_mc_private from public,anon,authenticated;
grant execute on function sho_mc_private.approve(uuid,uuid,bigint,text),sho_mc_private.stop(uuid,uuid,bigint),sho_mc_private.append_message(uuid,uuid,bigint,text,text,text) to service_role;
commit;
