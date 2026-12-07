-- Preserve user schedules and trip receipts when a browser push subscription is removed.
-- Existing profile/user deletion still cascades. No untested endpoint may receive a delivery.
SELECT pg_catalog.pg_advisory_xact_lock(80311605);
ALTER TABLE sho_arrival_control_private.rules_v3
 DROP CONSTRAINT rules_v3_device_id_fkey, ALTER COLUMN device_id DROP NOT NULL,
 ADD CONSTRAINT rules_v3_device_id_fkey FOREIGN KEY(device_id) REFERENCES public.sho_push_devices_v3(id) ON DELETE SET NULL;
ALTER TABLE public.sho_arrival_activations_v1
 DROP CONSTRAINT sho_arrival_activations_v1_device_id_fkey, ALTER COLUMN device_id DROP NOT NULL,
 ADD CONSTRAINT sho_arrival_activations_v1_device_id_fkey FOREIGN KEY(device_id) REFERENCES public.sho_push_devices_v3(id) ON DELETE SET NULL;
CREATE OR REPLACE FUNCTION sho_arrival_control_private.detach_device_v8()
 RETURNS trigger LANGUAGE plpgsql SET search_path='' AS $function$
BEGIN
 -- Cancel the active delivery capability before the device reference is removed.
 -- Keep consumed trip receipts so re-registration does not replay a bus.
 UPDATE public.sho_arrival_activations_v1 SET state='cancelled' WHERE device_id=OLD.id AND state IN ('armed','claimed');
 RETURN OLD;
END $function$;
REVOKE ALL ON FUNCTION sho_arrival_control_private.detach_device_v8() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER sho_arrival_detach_device_v8 BEFORE DELETE ON public.sho_push_devices_v3
 FOR EACH ROW EXECUTE FUNCTION sho_arrival_control_private.detach_device_v8();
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
 if p_id is null or p_profile is null or p_profile not in ('zsolt','monika') or p_action is null or p_action not in ('arm','status','cancel','edit') or p_endpoint is null or pg_catalog.length(p_endpoint) not between 60 and 1800 then return '{"ok":false,"error":"invalid_request"}'::jsonb; end if;
 select d.id,d.profile_key into dev,owner_profile from public.sho_push_devices_v3 d where d.user_id=u and d.profile_key=p_profile and d.endpoint=p_endpoint and d.enabled and d.last_test_at is not null;
 if dev is null then return '{"ok":false,"error":"current_device_not_subscribed"}'::jsonb; end if;
 if owner_profile is null or owner_profile not in ('zsolt','monika') or not exists(select 1 from public.hh_profile_access pa where pa.user_id=u and pa.profile_key=owner_profile) then return '{"ok":false,"error":"profile_access_denied"}'::jsonb; end if;
 perform pg_catalog.pg_advisory_xact_lock(80311605);
 n:=pg_catalog.clock_timestamp();local_now:=n at time zone 'Europe/Budapest';local_day:=local_now::date;
 select * into r from sho_arrival_control_private.rules_v3 where id=p_id and user_id=u and profile_key=owner_profile and (device_id=dev or (device_id is null and p_action in ('status','cancel')));
 -- Recover only a detached rule identified by the original local UUID, exact authenticated user/profile and a tested endpoint.
 -- Never transfer a rule still bound to another device or re-enable a cancelled schedule.
 if p_action='status' and r.id is not null and r.enabled then
  if r.device_id is null then
   if exists(select 1 from sho_arrival_control_private.rules_v3 x where x.id<>r.id and x.enabled and x.user_id=u and x.profile_key=owner_profile and x.device_id=dev and x.route_key=r.route_key and x.direction_id=r.direction_id and x.stop_id=r.stop_id and x.trigger_kind=r.trigger_kind) then
    return '{"ok":false,"error":"duplicate_active"}'::jsonb;
   end if;
   update sho_arrival_control_private.rules_v3 set device_id=dev,activation_id=null where id=r.id returning * into r;
  end if;
  if not exists(select 1 from cron.job where jobname='sho-arrival-wake-v3' and active) then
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
  if exists(select 1 from sho_arrival_control_private.rules_v3 x where x.id<>r.id and x.enabled and x.user_id=u and x.profile_key=owner_profile and x.device_id=dev and x.route_key=p_route and x.direction_id=p_direction and x.stop_id=p_stop and x.trigger_kind=p_trigger) then return '{"ok":false,"error":"duplicate_active"}'::jsonb; end if;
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
  if not exists(select 1 from cron.job where jobname='sho-arrival-wake-v3' and active) then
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
  when child.state='claimed' and child.delivery_expires_at>n then 'processing'
  when child.state='armed' and child.armed_at<=n and child.expires_at>n then 'watching'
  when win.day_key is not null then 'starting'
  else 'scheduled' end;
 return pg_catalog.jsonb_build_object('ok',true,'id',r.id,'profile',r.profile_key,'state',case when r.enabled then 'armed' else r.disabled_state end,'phase',phase,'routeKey',r.route_key,'directionId',r.direction_id,'stopId',r.stop_id,'trigger',r.trigger_kind,'repeat',r.repeat_kind,'date',r.start_date,'startTime',to_char(r.start_time,'HH24:MI'),'endTime',to_char(r.end_time,'HH24:MI'));
end $function$;
CREATE OR REPLACE FUNCTION sho_arrival_control_private.materialize_v3(p_now timestamp with time zone)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare r sho_arrival_control_private.rules_v3%rowtype;
 a public.sho_arrival_activations_v1%rowtype; win record; id_new uuid; local_now timestamp;
begin
 local_now:=p_now at time zone 'Europe/Budapest';
 -- Delivery attempts never close a scheduled watch. Expired attempts are not retried.
 update public.sho_arrival_activations_v1 set state='uncertain' where watch_activation_id is not null and state='claimed' and delivery_expires_at<=p_now;
 for r in select * from sho_arrival_control_private.rules_v3 where enabled order by id for update loop
  if not exists(select 1 from public.sho_push_devices_v3 d where d.id=r.device_id and d.user_id=r.user_id and d.profile_key=r.profile_key and d.enabled and d.last_test_at is not null)
    or not exists(select 1 from public.hh_profile_access pa where pa.user_id=r.user_id and pa.profile_key=r.profile_key) then
   update public.sho_arrival_activations_v1 set state='cancelled' where id=r.activation_id and state in ('armed','claimed');
   -- A temporarily missing/unverified device pauses delivery, not the user's saved schedule.
   update sho_arrival_control_private.rules_v3 set activation_id=null where id=r.id;
   if not exists(select 1 from public.hh_profile_access pa where pa.user_id=r.user_id and pa.profile_key=r.profile_key) then
    update sho_arrival_control_private.rules_v3 set enabled=false,disabled_state='revoked' where id=r.id;
   end if;
   if r.repeat_kind='once' and local_now >= (r.start_date+(case when r.end_time<r.start_time then 1 else 0 end)+r.end_time) then
    update sho_arrival_control_private.rules_v3 set enabled=false,disabled_state='expired' where id=r.id;
   end if;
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
  -- One watch spans the configured window. Separate delivery rows carry per-trip claims.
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
  if r.occurrence_done then
   r.occurrence_done:=false;
   update sho_arrival_control_private.rules_v3 set occurrence_done=false where id=r.id;
  end if;
  if a.id is not null and a.state in ('armed','claimed') then continue; end if;
  if (select count(*) from public.sho_arrival_activations_v1 where state='armed' and expires_at>p_now)>=10 then continue; end if;
  if exists(select 1 from public.sho_arrival_activations_v1 x where x.user_id=r.user_id and x.profile_key=r.profile_key and x.device_id=r.device_id and x.route_key=r.route_key and x.direction_id=r.direction_id and x.stop_id=r.stop_id and x.trigger_kind=r.trigger_kind and x.state='armed' and x.expires_at>p_now) then continue; end if;
  id_new:=pg_catalog.gen_random_uuid();
  insert into public.sho_arrival_activations_v1(id,user_id,profile_key,device_id,route_key,direction_id,stop_id,trigger_kind,armed_at,expires_at,watch_rule_id)
   values(id_new,r.user_id,r.profile_key,r.device_id,r.route_key,r.direction_id,r.stop_id,r.trigger_kind,p_now,least(win.ends_at,p_now+interval '2 hours'),r.id);
  update sho_arrival_control_private.rules_v3 set activation_id=id_new where id=r.id;
 end loop;
end $function$;
CREATE OR REPLACE FUNCTION sho_arrival_control_private.wake_v3()
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
 if not pg_catalog.pg_try_advisory_xact_lock(80311605) then return; end if;
 if not exists(select 1 from cron.job where jobname='sho-arrival-controlled-v1' and active) then
  perform sho_arrival_control_private.materialize_v3(pg_catalog.clock_timestamp());
  if exists(select 1 from public.sho_arrival_activations_v1 where state='armed') then
   perform cron.schedule('sho-arrival-controlled-v1','15 seconds','select sho_arrival_control_private.tick_v1()');
  end if;
 end if;
 if not exists(select 1 from sho_arrival_control_private.rules_v3 r join public.sho_push_devices_v3 d on d.id=r.device_id and d.user_id=r.user_id and d.profile_key=r.profile_key where r.enabled and d.enabled and d.last_test_at is not null) then
  perform cron.unschedule('sho-arrival-wake-v3');
 end if;
end $function$;
