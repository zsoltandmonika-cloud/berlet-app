
\set ON_ERROR_STOP on
-- Isolated PostgreSQL CI fixture; no real user, endpoint, network, or Supabase secrets.
create role anon;
create role authenticated;
create role service_role;
create schema auth;
create schema cron;
create schema net;
create schema sho_arrival_private;
create schema sho_arrival_control_private;
revoke all on schema sho_arrival_control_private from public,anon,authenticated;
grant usage on schema sho_arrival_control_private to authenticated;
grant usage on schema auth to authenticated;
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
create function auth.jwt() returns jsonb language sql stable as $$ select '{"is_anonymous":false}'::jsonb $$;
create table public.hh_profile_access(profile_key text,user_id uuid,primary key(profile_key,user_id));
create table public.sho_push_devices_v3(id uuid primary key,user_id uuid not null,profile_key text not null,endpoint text not null,enabled boolean not null,last_test_at timestamptz);
create table public.sho_arrival_activations_v1(
 id uuid primary key,user_id uuid not null,profile_key text not null,device_id uuid not null references public.sho_push_devices_v3(id),
 route_key text not null,direction_id smallint not null,stop_id text not null,trigger_kind text not null,
 armed_at timestamptz not null,expires_at timestamptz not null,state text not null default 'armed',
 event_key text, observed_at timestamptz,claimed_at timestamptz,delivery_expires_at timestamptz,
 check(expires_at>armed_at and expires_at<=armed_at+interval '2 hours'),
 check(state in ('armed','claimed','provider-accepted','revoked','expired','failed','uncertain','cancelled'))
);
create table cron.job(jobname text primary key,active boolean default true);
create function cron.schedule(text,text,text) returns bigint language sql as $$ insert into cron.job(jobname) values($1) on conflict(jobname) do update set active=true returning 1::bigint $$;
create function cron.unschedule(text) returns boolean language sql as $$ delete from cron.job where jobname=$1 returning true $$;
create function sho_arrival_private.issue_tick_proof() returns text language sql as $$ select 'fake-proof' $$;
create table net.calls(n bigint generated always as identity);
create function net.http_post(url text,headers jsonb,body jsonb,timeout_milliseconds integer) returns bigint language sql as $$ insert into net.calls default values returning n $$;

\ir recurring-control-v3.sql
\ir status-edit-v4.sql

insert into public.hh_profile_access values ('zsolt','00000000-0000-0000-0000-000000000001'),('monika','00000000-0000-0000-0000-000000000002');
insert into public.sho_push_devices_v3 values
 ('00000000-0000-0000-0000-000000000011','00000000-0000-0000-0000-000000000001','zsolt',repeat('z',70),true,now()),
 ('00000000-0000-0000-0000-000000000022','00000000-0000-0000-0000-000000000002','monika',repeat('m',70),true,now());

do $$
declare w record; z uuid:='00000000-0000-0000-0000-000000000101'; m uuid:='00000000-0000-0000-0000-000000000102';
 zchild uuid; mchild uuid; znext uuid; nextday uuid; res jsonb;
begin
 select * into w from sho_arrival_control_private.window_v3('2026-12-06 08:30:00+00','daily','2026-12-06','09:17','16:17');
 if w.day_key is distinct from date '2026-12-06' or w.starts_at is distinct from timestamptz '2026-12-06 08:17:00+00' or w.ends_at is distinct from timestamptz '2026-12-06 15:17:00+00' then raise exception 'daily civil window'; end if;
 select * into w from sho_arrival_control_private.window_v3('2026-12-05 01:00:00+00','weekdays','2026-12-01','22:00','06:00');
 if w.day_key is distinct from date '2026-12-04' then raise exception 'Friday overnight'; end if;
 if exists(select 1 from sho_arrival_control_private.window_v3('2026-12-06 01:00:00+00','weekdays','2026-12-01','22:00','06:00')) then raise exception 'Saturday rule forbidden'; end if;
 if has_table_privilege('authenticated','sho_arrival_control_private.rules_v3','SELECT') or has_function_privilege('anon','public.sho_arrival_control_v3(text,text,uuid,text,text,integer,text,text,text,date,time,time)','EXECUTE') then raise exception 'access privileges'; end if;
 perform set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',true);
 res:=public.sho_arrival_control_v3('arm',repeat('z',70),z,'monika','bus:260',1,'F00630','arrival','daily',null,'09:17','16:17');
 if res->>'error' is distinct from 'current_device_not_subscribed' then raise exception 'wrong profile accepted'; end if;
 res:=public.sho_arrival_control_v3('arm',repeat('z',70),z,'zsolt','bus:260',1,'F00630','arrival','daily',null,'09:17','16:17');
 if res->>'state' is distinct from 'armed' then raise exception 'arm zsolt: %',res; end if;
 res:=public.sho_arrival_control_v3('arm',repeat('z',70),z,'zsolt','bus:260',1,'F00630','arrival','daily',null,'09:17','16:17');
 if res->>'state' is distinct from 'armed' then raise exception 'idempotent arm'; end if;
 perform set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000002',true);
 res:=public.sho_arrival_control_v3('status',repeat('m',70),z,'monika');
 if res->>'state' is distinct from 'not_found' then raise exception 'cross-profile status'; end if;
 res:=public.sho_arrival_control_v3('cancel',repeat('m',70),z,'monika');
 if res->>'state' is distinct from 'not_found' then raise exception 'cross-profile cancel'; end if;
 res:=public.sho_arrival_control_v3('arm',repeat('m',70),m,'monika','bus:260',0,'F00631','arrival','daily',null,'09:17','16:17');
 if res->>'state' is distinct from 'armed' then raise exception 'arm monika'; end if;
 -- Use a fixed test date rather than CI wall-clock.
 update sho_arrival_control_private.rules_v3 set start_date='2026-12-06';
 perform sho_arrival_control_private.materialize_v3('2026-12-06 08:17:00+00');
 select activation_id into zchild from sho_arrival_control_private.rules_v3 where id=z;
 select activation_id into mchild from sho_arrival_control_private.rules_v3 where id=m;
 if zchild is null or mchild is null or zchild=mchild then raise exception 'independent children'; end if;
 if (select count(*) from public.sho_arrival_activations_v1 where state='armed')<>2 then raise exception 'parallel activation'; end if;
 perform sho_arrival_control_private.materialize_v3('2026-12-06 08:18:00+00');
 if (select count(*) from public.sho_arrival_activations_v1)<>2 then raise exception 'duplicate child'; end if;
 update public.sho_arrival_activations_v1 set state='provider-accepted',event_key='fake-event' where id=mchild;
 perform sho_arrival_control_private.materialize_v3('2026-12-06 10:17:00+00');
 select activation_id into znext from sho_arrival_control_private.rules_v3 where id=z;
 if znext is null or znext=zchild or (select state from public.sho_arrival_activations_v1 where id=zchild)<>'expired' then raise exception 'long window handoff'; end if;
 if (select activation_id from sho_arrival_control_private.rules_v3 where id=m) is distinct from mchild then raise exception 'second delivery in same occurrence'; end if;
 perform sho_arrival_control_private.materialize_v3('2026-12-07 08:17:00+00');
 select activation_id into nextday from sho_arrival_control_private.rules_v3 where id=m;
 if nextday is null or nextday=mchild then raise exception 'daily rearm'; end if;
 res:=public.sho_arrival_control_v3('cancel',repeat('m',70),m,'monika');
 if res->>'state' is distinct from 'cancelled' or (select state from public.sho_arrival_activations_v1 where id=nextday)<>'cancelled' then raise exception 'cancel rule'; end if;
 if not (select enabled from sho_arrival_control_private.rules_v3 where id=z) then raise exception 'cancel affected other owner'; end if;
 if (select count(*) from net.calls)<>0 then raise exception 'unexpected acquisition'; end if;
 raise notice 'PASS: civil windows, authorization, idempotency, independent profiles, long window, daily rearm, cancellation';
end $$;

-- Active rule edit keeps identity, does not rearm on status reads, never crosses profiles.
do $$
declare z uuid:='00000000-0000-0000-0000-000000000101'; m uuid:='00000000-0000-0000-0000-000000000102'; 
 oldchild uuid; res jsonb; count_before bigint; n timestamptz:=clock_timestamp(); local_day date:=(n at time zone 'Europe/Budapest')::date;
begin
 perform set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',true);
 update sho_arrival_control_private.rules_v3 set start_date=local_day, start_time='00:00',end_time='23:59:59',occurrence_date=local_day,occurrence_done=false where id=z;
 select activation_id into oldchild from sho_arrival_control_private.rules_v3 where id=z;
 update public.sho_arrival_activations_v1 set state='armed',armed_at=n-interval '1 minute',expires_at=n+interval '59 minutes',event_key=null where id=oldchild;
 select count(*) into count_before from public.sho_arrival_activations_v1;
 res:=public.sho_arrival_control_v3('status',repeat('z',70),z,'zsolt');
 if res->>'phase' is distinct from 'watching' or res->>'state' is distinct from 'armed' then raise exception 'actual watching status: %',res; end if;
 if (select count(*) from public.sho_arrival_activations_v1)<>count_before then raise exception 'status side effect'; end if;
 res:=public.sho_arrival_control_v3('edit',repeat('z',70),z,'zsolt','bus:260',1,'F00630','arrival','daily',null,'00:00','23:59:59');
 if res->>'state' is distinct from 'armed' or (select activation_id from sho_arrival_control_private.rules_v3 where id=z) is distinct from oldchild then raise exception 'no-op edit reset'; end if;
 res:=public.sho_arrival_control_v3('edit',repeat('z',70),z,'zsolt','bus:260',1,'008412','arrival','daily',null,'09:17','16:17');
 if res->>'id' is distinct from z::text or res->>'state' is distinct from 'armed' or res->>'startTime' is distinct from '09:17' or res->>'stopId' is distinct from '008412' then raise exception 'edit not atomic: %',res; end if;
 if (select state from public.sho_arrival_activations_v1 where id=oldchild) is distinct from 'cancelled' then raise exception 'old child not retired'; end if;
 if not (select enabled from sho_arrival_control_private.rules_v3 where id=z) then raise exception 'edit disabled parent'; end if;
 perform set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000002',true);
 res:=public.sho_arrival_control_v3('edit',repeat('m',70),z,'monika','bus:260',0,'F00631','arrival','daily',null,'09:00','10:00');
 if res->>'state' is distinct from 'not_found' then raise exception 'cross-profile edit'; end if;
 if (select start_time from sho_arrival_control_private.rules_v3 where id=z) is distinct from time '09:17' then raise exception 'profile isolation'; end if;
 raise notice 'PASS: read-only actual status, idempotent edit, atomic active edit, same ID and profile isolation';
end $$;
