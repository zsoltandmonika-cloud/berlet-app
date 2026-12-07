-- Authenticated rule owner can inspect, edit and cancel even without a push subscription. Arm/rebind still require verified endpoint.
SELECT pg_catalog.pg_advisory_xact_lock(80311605);
CREATE OR REPLACE FUNCTION sho_arrival_control_private.control_v3(p_action text, p_endpoint text, p_id uuid, p_profile text, p_route text, p_direction integer, p_stop text, p_trigger text, p_repeat text, p_date date, p_start time without time zone, p_end time without time zone)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare u uuid:=auth.uid(); dev uuid; owner_profile text; r sho_arrival_control_private.rules_v3%rowtype;
 n timestamptz; local_day date; local_now timestamp; child public.sho_arrival_activations_v1%rowtype; phase text; win record; changed boolean;
begin
 if u is null or coalesce(auth.jwt()->>'is_anonymous','false')='true' then return '{"ok":false,"error":"authentication_required"}'::jsonb; end if;
 if p_id is null or p_profile is null or p_profile not in ('zsolt','monika') or p_action is null or p_action not in ('arm','status','cancel','edit') or (p_action='arm' and (p_endpoint is null or pg_catalog.length(p_endpoint) not between 60 and 1800)) then return '{"ok":false,"error":"invalid_request"}'::jsonb; end if;
 select d.id,d.profile_key into dev,owner_profile from public.sho_push_devices_v3 d where d.user_id=u and d.profile_key=p_profile and d.endpoint=p_endpoint and d.enabled and d.last_test_at is not null;
 owner_profile:=p_profile;
 if not exists(select 1 from public.hh_profile_access pa where pa.user_id=u and pa.profile_key=owner_profile) then return '{"ok":false,"error":"profile_access_denied"}'::jsonb; end if;
 if p_action='arm' and dev is null then return '{"ok":false,"error":"current_device_not_subscribed"}'::jsonb; end if;
 perform pg_catalog.pg_advisory_xact_lock(80311605);
 n:=pg_catalog.clock_timestamp();local_now:=n at time zone 'Europe/Budapest';local_day:=local_now::date;
 select * into r from sho_arrival_control_private.rules_v3 where id=p_id and user_id=u and profile_key=owner_profile and (p_action<>'arm' or device_id=dev);
 -- Recover only a detached rule identified by the original local UUID, exact authenticated user/profile and a tested endpoint.
 -- Never transfer a rule still bound to another device or re-enable a cancelled schedule.
 if p_action='status' and r.id is not null and r.enabled then
  if r.repeat_kind='once' and local_now >= (r.start_date+(case when r.end_time<r.start_time then 1 else 0 end)+r.end_time) then
   update public.sho_arrival_activations_v1 set state='cancelled' where id=r.activation_id and state in ('armed','claimed');
   update sho_arrival_control_private.rules_v3 set enabled=false,disabled_state='expired' where id=r.id returning * into r;
  end if;
  if r.enabled and r.device_id is null and dev is not null then
   if exists(select 1 from sho_arrival_control_private.rules_v3 x where x.id<>r.id and x.enabled and x.user_id=u and x.profile_key=owner_profile and x.device_id=dev and x.route_key=r.route_key and x.direction_id=r.direction_id and x.stop_id=r.stop_id and x.trigger_kind=r.trigger_kind) then
    return '{"ok":false,"error":"duplicate_active"}'::jsonb;
   end if;
   update sho_arrival_control_private.rules_v3 set device_id=dev,activation_id=null where id=r.id returning * into r;
  end if;
  if r.enabled and r.device_id is not null and exists(select 1 from public.sho_push_devices_v3 d where d.id=r.device_id and d.user_id=u and d.profile_key=owner_profile and d.enabled and d.last_test_at is not null) and not exists(select 1 from cron.job where jobname='sho-arrival-wake-v3' and active) then
   perform cron.schedule('sho-arrival-wake-v3','* * * * *','select sho_arrival_control_private.wake_v3()');
  end if;
 end if;
 if p_action='arm' then
  if r.id is not null then
   if r.route_key is distinct from p_route or r.direction_id is distinct from p_direction or r.stop_id is distinct from p_stop or r.trigger_kind is distinct from p_trigger or r.repeat_kind is distinct from p_repeat or r.start_time is distinct from p_start or r.end_time is distinct from p_end or (p_repeat='once' and r.start_date is distinct from p_date) then return '{"ok":false,"error":"activation_conflict"}'::jsonb; end if;
  else
   if not coalesce(p_route='bus:260' and p_trigger in ('arrival','approach') and ((p_direction=1 and p_stop in ('007881','007883','007949','008412','009153','056123','056124','F00518','F00520','F00522','F00549','F00592','F00596','F00597','F00617','F00630','F00680')) or (p_direction=0 and p_stop in ('007949','009153','056124','F00519','F00521','F00550','F00558','F00570','F00618','F00631','F00669'))),false) then return '{"ok":false,"error":"outside_pilot_scope"}'::jsonb; end if;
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
 elsif p_action='edit' then
  if not r.enabled then return '{"ok":false,"error":"rule_inactive"}'::jsonb; end if;
  if not coalesce(p_route='bus:260' and p_trigger in ('arrival','approach') and ((p_direction=1 and p_stop in ('007881','007883','007949','008412','009153','056123','056124','F00518','F00520','F00522','F00549','F00592','F00596','F00597','F00617','F00630','F00680')) or (p_direction=0 and p_stop in ('007949','009153','056124','F00519','F00521','F00550','F00558','F00570','F00618','F00631','F00669'))),false) then return '{"ok":false,"error":"outside_pilot_scope"}'::jsonb; end if;
  if p_repeat is null or p_repeat not in ('once','daily','weekdays') or p_start is null or p_end is null or p_start=p_end or p_start>=time '24:00' or p_end>=time '24:00' or (p_repeat='once' and (p_date is null or p_date<local_day-1 or local_now>=(p_date+(case when p_end<p_start then 1 else 0 end)+p_end))) then return '{"ok":false,"error":"outside_pilot_window"}'::jsonb; end if;
  if exists(select 1 from sho_arrival_control_private.rules_v3 x where x.id<>r.id and x.enabled and x.user_id=u and x.profile_key=owner_profile and x.device_id=r.device_id and x.route_key=p_route and x.direction_id=p_direction and x.stop_id=p_stop and x.trigger_kind=p_trigger) then return '{"ok":false,"error":"duplicate_active"}'::jsonb; end if;
  changed:=r.route_key is distinct from p_route or r.direction_id is distinct from p_direction or r.stop_id is distinct from p_stop or r.trigger_kind is distinct from p_trigger or r.repeat_kind is distinct from p_repeat or r.start_time is distinct from p_start or r.end_time is distinct from p_end or (p_repeat='once' and r.start_date is distinct from p_date);
  if changed then
   select * into child from public.sho_arrival_activations_v1 where id=r.activation_id for update;
   if child.state='claimed' and child.delivery_expires_at>n then return '{"ok":false,"error":"delivery_in_progress"}'::jsonb; end if;
   -- Editing reopens the configured window; the per-trip ledger preserves deduplication.
   if child.state='armed' then
    update public.sho_arrival_activations_v1 set state='cancelled' where id=child.id and state='armed';
   end if;
   update sho_arrival_control_private.rules_v3 set
    route_key=p_route,direction_id=p_direction,stop_id=p_stop,trigger_kind=p_trigger,
    repeat_kind=p_repeat,start_date=case when p_repeat='once' then p_date when r.repeat_kind='once' then local_day else r.start_date end,
    start_time=p_start,end_time=p_end,activation_id=null,
    occurrence_done=false
   where id=r.id returning * into r;
  end if;
  if exists(select 1 from public.sho_push_devices_v3 d where d.id=r.device_id and d.user_id=u and d.profile_key=owner_profile and d.enabled and d.last_test_at is not null) and not exists(select 1 from cron.job where jobname='sho-arrival-wake-v3' and active) then
   perform cron.schedule('sho-arrival-wake-v3','* * * * *','select sho_arrival_control_private.wake_v3()');
  end if;
 elsif p_action='cancel' then
  update public.sho_arrival_activations_v1 set state='cancelled' where id=r.activation_id and state in ('armed','claimed');
  update sho_arrival_control_private.rules_v3 set enabled=false,disabled_state='cancelled' where id=r.id returning * into r;
 end if;
 -- Status restores a detached, previously enabled schedule only after exact device verification.
 select * into child from public.sho_arrival_activations_v1 where id=r.activation_id;
 select * into win from sho_arrival_control_private.window_v3(n,r.repeat_kind,r.start_date,r.start_time,r.end_time);
 phase:=case when not r.enabled then 'inactive'
  when not exists(select 1 from public.sho_push_devices_v3 d where d.id=r.device_id and d.user_id=u and d.profile_key=owner_profile and d.enabled and d.last_test_at is not null) then 'device_pending'
  when child.state='claimed' and child.delivery_expires_at>n then 'processing'
  when child.state='armed' and child.armed_at<=n and child.expires_at>n then 'watching'
  when win.day_key is not null then 'starting'
  else 'scheduled' end;
 return pg_catalog.jsonb_build_object('ok',true,'id',r.id,'profile',r.profile_key,'state',case when r.enabled then 'armed' else r.disabled_state end,'phase',phase,'routeKey',r.route_key,'directionId',r.direction_id,'stopId',r.stop_id,'trigger',r.trigger_kind,'repeat',r.repeat_kind,'date',r.start_date,'startTime',to_char(r.start_time,'HH24:MI'),'endTime',to_char(r.end_time,'HH24:MI'));
end $function$;
