
-- Applied to HealthHub-Core on 2026-12-06; version 20261206083815. Reuses proven one-shot delivery and <=2h activation slices.
-- One notification per rule per occurrence (day/window), no retries after uncertain delivery.
-- The old 260 controls and Edge function remain unchanged.
create table if not exists sho_arrival_control_private.rules_v3 (
 id uuid primary key,
 user_id uuid not null,
 profile_key text not null check (profile_key in ('zsolt','monika')),
 device_id uuid not null references public.sho_push_devices_v3(id) on delete cascade,
 route_key text not null check(route_key='bus:260'),
 direction_id smallint not null check(direction_id in (0,1)),
 stop_id text not null,
 trigger_kind text not null check(trigger_kind in ('arrival','approach')),
 repeat_kind text not null check(repeat_kind in ('once','daily','weekdays')),
 start_date date not null,
 start_time time not null,
 end_time time not null,
 enabled boolean not null default true,
 disabled_state text not null default 'cancelled',
 occurrence_date date,
 activation_id uuid references public.sho_arrival_activations_v1(id) on delete set null,
 occurrence_done boolean not null default false,
 foreign key(profile_key,user_id) references public.hh_profile_access(profile_key,user_id) on delete cascade,
 check(start_time<>end_time),
 check ((direction_id=1 and stop_id in ('F00630','008412')) or (direction_id=0 and stop_id in ('F00631','F00570')))
);
alter table sho_arrival_control_private.rules_v3 enable row level security;
revoke all on sho_arrival_control_private.rules_v3 from public,anon,authenticated,service_role;

-- Resolve the currently open Budapest civil-time window, including overnight weekdays.
-- DST gap: skip invalid civil times; repeated hour uses PostgreSQL's standard-time mapping.
create or replace function sho_arrival_control_private.window_v3(
 p_now timestamptz,p_repeat text,p_date date,p_start time,p_end time)
returns table(day_key date, starts_at timestamptz, ends_at timestamptz)
language sql stable security invoker set search_path='' as $fn$
 with local_day as (select (p_now at time zone 'Europe/Budapest')::date as d),
 days as (select d from local_day union all select d-1 from local_day),
 civil as (select d,(d+p_start) a,(d+(case when p_end<p_start then 1 else 0 end)+p_end) b
   from days where d>=p_date and (p_repeat='daily' or
    (p_repeat='once' and d=p_date) or
    (p_repeat='weekdays' and extract(isodow from d) between 1 and 5))),
 z as (select d,a,b,a at time zone 'Europe/Budapest' aa,b at time zone 'Europe/Budapest' bb from civil)
 select d,aa,bb from z where aa<=p_now and p_now<bb and
  aa at time zone 'Europe/Budapest'=a and bb at time zone 'Europe/Budapest'=b
 order by d desc limit 1
$fn$;
revoke all on function sho_arrival_control_private.window_v3(timestamptz,text,date,time,time) from public,anon,authenticated,service_role;

-- Called only by the existing scheduler or its idle wake-up, under the same advisory lock.
create or replace function sho_arrival_control_private.materialize_v3(p_now timestamptz)
returns void language plpgsql security invoker set search_path='' as $fn$
declare r sho_arrival_control_private.rules_v3%rowtype;
 a public.sho_arrival_activations_v1%rowtype; win record; id_new uuid; local_now timestamp;
begin
 local_now:=p_now at time zone 'Europe/Budapest';
 for r in select * from sho_arrival_control_private.rules_v3 where enabled order by id for update loop
  if not exists(select 1 from public.sho_push_devices_v3 d where d.id=r.device_id and d.user_id=r.user_id and d.profile_key=r.profile_key and d.enabled and d.last_test_at is not null)
    or not exists(select 1 from public.hh_profile_access pa where pa.user_id=r.user_id and pa.profile_key=r.profile_key) then
   update public.sho_arrival_activations_v1 set state='cancelled' where id=r.activation_id and state in ('armed','claimed');
   update sho_arrival_control_private.rules_v3 set enabled=false,disabled_state='revoked' where id=r.id;
   continue;
  end if;
  select * into a from public.sho_arrival_activations_v1 where id=r.activation_id;
  if a.state='armed' and a.expires_at<=p_now then
   update public.sho_arrival_activations_v1 set state='expired' where id=a.id and state='armed' returning * into a;
   if a.id is null then select * into a from public.sho_arrival_activations_v1 where id=r.activation_id; end if;
  end if;
  if a.state='claimed' and a.delivery_expires_at<=p_now then
   update public.sho_arrival_activations_v1 set state='uncertain' where id=a.id and state='claimed' returning * into a;
   if a.id is null then select * into a from public.sho_arrival_activations_v1 where id=r.activation_id; end if;
  end if;
  -- Any claimed/attempted event is final for this occurrence, including uncertain or failed.
  if a.id is not null and (a.event_key is not null or a.state not in ('armed','expired')) then
   r.occurrence_done:=true;
   update sho_arrival_control_private.rules_v3 set occurrence_done=true where id=r.id;
   if r.repeat_kind='once' and a.state<>'claimed' then
    update sho_arrival_control_private.rules_v3 set enabled=false,disabled_state=a.state where id=r.id;
    continue;
   end if;
  end if;
  select * into win from sho_arrival_control_private.window_v3(p_now,r.repeat_kind,r.start_date,r.start_time,r.end_time);
  if not found then
   if r.repeat_kind='once' and coalesce(a.state,'')<>'claimed' and local_now >= (r.start_date+(case when r.end_time<r.start_time then 1 else 0 end)+r.end_time) then
    update sho_arrival_control_private.rules_v3 set enabled=false,disabled_state='expired' where id=r.id;
   end if;
   continue;
  end if;
  if r.occurrence_date is distinct from win.day_key then
   -- Keep a live/claimed child isolated from the next occurrence.
   if a.id is not null and a.state='armed' then continue; end if;
   r.occurrence_date:=win.day_key;r.occurrence_done:=false;r.activation_id:=null;
   update sho_arrival_control_private.rules_v3 set occurrence_date=win.day_key,occurrence_done=false,activation_id=null where id=r.id;
  end if;
  if r.occurrence_done or (a.id is not null and a.state in ('armed','claimed')) then continue; end if;
  if (select count(*) from public.sho_arrival_activations_v1 where state='armed' and expires_at>p_now)>=10 then continue; end if;
  if exists(select 1 from public.sho_arrival_activations_v1 x where x.user_id=r.user_id and x.profile_key=r.profile_key and x.device_id=r.device_id and x.route_key=r.route_key and x.direction_id=r.direction_id and x.stop_id=r.stop_id and x.trigger_kind=r.trigger_kind and x.state='armed' and x.expires_at>p_now) then continue; end if;
  id_new:=pg_catalog.gen_random_uuid();
  insert into public.sho_arrival_activations_v1(id,user_id,profile_key,device_id,route_key,direction_id,stop_id,trigger_kind,armed_at,expires_at)
   values(id_new,r.user_id,r.profile_key,r.device_id,r.route_key,r.direction_id,r.stop_id,r.trigger_kind,p_now,least(win.ends_at,p_now+interval '2 hours'));
  update sho_arrival_control_private.rules_v3 set activation_id=id_new where id=r.id;
 end loop;
end $fn$;
revoke all on function sho_arrival_control_private.materialize_v3(timestamptz) from public,anon,authenticated,service_role;

-- Same single acquisition scheduler, no new Edge deployment. Hand off expired slices atomically.
create or replace function sho_arrival_control_private.tick_v1()
returns void language plpgsql security invoker set search_path='' as $fn$
declare n timestamptz;
begin
 if not pg_catalog.pg_try_advisory_xact_lock(80311605) then return; end if;
 n:=pg_catalog.clock_timestamp();
 update public.sho_arrival_activations_v1 set state='expired' where state='armed' and expires_at<=n;
 perform sho_arrival_control_private.materialize_v3(n);
 if not exists(select 1 from public.sho_arrival_activations_v1 where state='armed') then
  perform cron.unschedule('sho-arrival-controlled-v1');
 elsif exists(select 1 from public.sho_arrival_activations_v1 where state='armed' and armed_at<=n and expires_at>n) then
  perform net.http_post(url:='https://vhsrupphzcjkdrusonzh.supabase.co/functions/v1/hh-bkk-live-v793-preview?arrivalScheduler=2',
    headers:=pg_catalog.jsonb_build_object('Content-Type','application/json','x-sho-arrival-proof',sho_arrival_private.issue_tick_proof()),body:='{}'::jsonb,timeout_milliseconds:=15000);
 end if;
end $fn$;
revoke all on function sho_arrival_control_private.tick_v1() from public,anon,authenticated,service_role;

-- Minute-level database wake-up only when schedules exist; no upstream request outside a live window.
create or replace function sho_arrival_control_private.wake_v3()
returns void language plpgsql security invoker set search_path='' as $fn$
begin
 if not pg_catalog.pg_try_advisory_xact_lock(80311605) then return; end if;
 if not exists(select 1 from cron.job where jobname='sho-arrival-controlled-v1' and active) then
  perform sho_arrival_control_private.materialize_v3(pg_catalog.clock_timestamp());
  if exists(select 1 from public.sho_arrival_activations_v1 where state='armed') then
   perform cron.schedule('sho-arrival-controlled-v1','15 seconds','select sho_arrival_control_private.tick_v1()');
  end if;
 end if;
 if not exists(select 1 from sho_arrival_control_private.rules_v3 where enabled) then
  perform cron.unschedule('sho-arrival-wake-v3');
 end if;
end $fn$;
revoke all on function sho_arrival_control_private.wake_v3() from public,anon,authenticated,service_role;

create or replace function sho_arrival_control_private.control_v3(
 p_action text,p_endpoint text,p_id uuid,p_profile text,p_route text,p_direction integer,p_stop text,p_trigger text,
 p_repeat text,p_date date,p_start time,p_end time)
returns jsonb language plpgsql security definer set search_path='' as $fn$
declare u uuid:=auth.uid(); dev uuid; owner_profile text; r sho_arrival_control_private.rules_v3%rowtype;
 n timestamptz; local_day date; local_now timestamp;
begin
 if u is null or coalesce(auth.jwt()->>'is_anonymous','false')='true' then return '{"ok":false,"error":"authentication_required"}'::jsonb; end if;
 if p_id is null or p_profile is null or p_profile not in ('zsolt','monika') or p_action is null or p_action not in ('arm','status','cancel') or p_endpoint is null or pg_catalog.length(p_endpoint) not between 60 and 1800 then return '{"ok":false,"error":"invalid_request"}'::jsonb; end if;
 select d.id,d.profile_key into dev,owner_profile from public.sho_push_devices_v3 d where d.user_id=u and d.profile_key=p_profile and d.endpoint=p_endpoint and d.enabled and d.last_test_at is not null;
 if dev is null then return '{"ok":false,"error":"current_device_not_subscribed"}'::jsonb; end if;
 if owner_profile is null or owner_profile not in ('zsolt','monika') or not exists(select 1 from public.hh_profile_access pa where pa.user_id=u and pa.profile_key=owner_profile) then return '{"ok":false,"error":"profile_access_denied"}'::jsonb; end if;
 perform pg_catalog.pg_advisory_xact_lock(80311605);
 n:=pg_catalog.clock_timestamp();local_now:=n at time zone 'Europe/Budapest';local_day:=local_now::date;
 select * into r from sho_arrival_control_private.rules_v3 where id=p_id and user_id=u and profile_key=owner_profile and device_id=dev;
 if p_action='arm' then
  if r.id is not null then
   if r.route_key is distinct from p_route or r.direction_id is distinct from p_direction or r.stop_id is distinct from p_stop or r.trigger_kind is distinct from p_trigger or r.repeat_kind is distinct from p_repeat or r.start_time is distinct from p_start or r.end_time is distinct from p_end or (p_repeat='once' and r.start_date is distinct from p_date) then return '{"ok":false,"error":"activation_conflict"}'::jsonb; end if;
  else
   if not coalesce(p_route='bus:260' and p_trigger in ('arrival','approach') and ((p_direction=1 and p_stop in ('F00630','008412')) or (p_direction=0 and p_stop in ('F00631','F00570'))),false) then return '{"ok":false,"error":"outside_pilot_scope"}'::jsonb; end if;
   if p_repeat is null or p_repeat not in ('once','daily','weekdays') or p_start is null or p_end is null or p_start=p_end or p_start>=time '24:00' or p_end>=time '24:00' or (p_repeat='once' and (p_date is null or p_date<local_day-1 or local_now>=(p_date+(case when p_end<p_start then 1 else 0 end)+p_end))) then return '{"ok":false,"error":"outside_pilot_window"}'::jsonb; end if;
   if exists(select 1 from sho_arrival_control_private.rules_v3 where id=p_id) then return '{"ok":false,"error":"activation_conflict"}'::jsonb; end if;
   if (select count(*) from sho_arrival_control_private.rules_v3 where enabled)>=10 then return '{"ok":false,"error":"activation_limit"}'::jsonb; end if;
   if exists(select 1 from sho_arrival_control_private.rules_v3 x where x.enabled and x.user_id=u and x.profile_key=owner_profile and x.device_id=dev and x.route_key=p_route and x.direction_id=p_direction and x.stop_id=p_stop and x.trigger_kind=p_trigger) then return '{"ok":false,"error":"duplicate_active"}'::jsonb; end if;
   insert into sho_arrival_control_private.rules_v3(id,user_id,profile_key,device_id,route_key,direction_id,stop_id,trigger_kind,repeat_kind,start_date,start_time,end_time)
    values(p_id,u,owner_profile,dev,p_route,p_direction,p_stop,p_trigger,p_repeat,case when p_repeat='once' then p_date else local_day end,p_start,p_end) returning * into r;
  end if;
  if r.enabled and not exists(select 1 from cron.job where jobname='sho-arrival-wake-v3' and active) then
   perform cron.schedule('sho-arrival-wake-v3','* * * * *','select sho_arrival_control_private.wake_v3()');
  end if;
 elsif r.id is null then return '{"ok":true,"state":"not_found"}'::jsonb;
 elsif p_action='cancel' then
  update public.sho_arrival_activations_v1 set state='cancelled' where id=r.activation_id and state in ('armed','claimed');
  update sho_arrival_control_private.rules_v3 set enabled=false,disabled_state='cancelled' where id=r.id returning * into r;
 end if;
 return pg_catalog.jsonb_build_object('ok',true,'id',r.id,'profile',r.profile_key,'state',case when r.enabled then 'armed' else r.disabled_state end,'routeKey',r.route_key,'directionId',r.direction_id,'stopId',r.stop_id,'trigger',r.trigger_kind);
end $fn$;
revoke all on function sho_arrival_control_private.control_v3(text,text,uuid,text,text,integer,text,text,text,date,time,time) from public,anon,authenticated,service_role;
grant execute on function sho_arrival_control_private.control_v3(text,text,uuid,text,text,integer,text,text,text,date,time,time) to authenticated;
create or replace function public.sho_arrival_control_v3(p_action text,p_endpoint text,p_id uuid,p_profile text,p_route text default null,p_direction integer default null,p_stop text default null,p_trigger text default null,p_repeat text default null,p_date date default null,p_start time default null,p_end time default null)
returns jsonb language sql security invoker set search_path='' as $fn$
 select sho_arrival_control_private.control_v3(p_action,p_endpoint,p_id,p_profile,p_route,p_direction,p_stop,p_trigger,p_repeat,p_date,p_start,p_end)
$fn$;
revoke all on function public.sho_arrival_control_v3(text,text,uuid,text,text,integer,text,text,text,date,time,time) from public,anon,authenticated,service_role;
grant execute on function public.sho_arrival_control_v3(text,text,uuid,text,text,integer,text,text,text,date,time,time) to authenticated;
