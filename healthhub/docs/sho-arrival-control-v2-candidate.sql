-- Candidate only; not applied. v1 stays intact. No new scheduler or tables.
create or replace function sho_arrival_control_private.control_v2(
 p_action text,p_endpoint text,p_id uuid,p_stop text,p_trigger text,p_start timestamptz,p_end timestamptz,p_route text,p_direction integer)
returns jsonb language plpgsql security definer set search_path='' as $fn$
declare
 u uuid:=auth.uid(); dev uuid; a public.sho_arrival_activations_v1%rowtype;
 n timestamptz:=pg_catalog.clock_timestamp(); actual_start timestamptz;
begin
 if u is null or coalesce(auth.jwt()->>'is_anonymous','false')='true' then return '{"ok":false,"error":"authentication_required"}'::jsonb; end if;
 if not exists(select 1 from public.hh_profile_access where user_id=u and profile_key='zsolt') then return '{"ok":false,"error":"profile_access_denied"}'::jsonb; end if;
 if p_endpoint is null or pg_catalog.length(p_endpoint) not between 60 and 1800 then return '{"ok":false,"error":"invalid_endpoint"}'::jsonb; end if;
 select d.id into dev from public.sho_push_devices_v3 d where d.user_id=u and d.profile_key='zsolt' and d.endpoint=p_endpoint and d.enabled and d.last_test_at is not null;
 if dev is null then return '{"ok":false,"error":"current_device_not_subscribed"}'::jsonb; end if;
 if p_id is null or p_action is null or p_action not in ('arm','status','cancel') then return '{"ok":false,"error":"invalid_request"}'::jsonb; end if;
 perform pg_catalog.pg_advisory_xact_lock(80311605);
 n:=pg_catalog.clock_timestamp();
 select * into a from public.sho_arrival_activations_v1 where id=p_id and user_id=u and profile_key='zsolt' and device_id=dev;
 if p_action='arm' then
  if a.id is not null then
   if a.route_key is distinct from p_route or a.direction_id is distinct from p_direction or a.stop_id is distinct from p_stop or a.trigger_kind is distinct from p_trigger or a.expires_at is distinct from p_end then return '{"ok":false,"error":"activation_conflict"}'::jsonb; end if;
  else
   if not coalesce(
    (p_route='bus:260' and p_direction=1 and p_stop in ('F00630','008412') and p_trigger in ('arrival','approach'))
    or (p_stop='F00590' and p_trigger='arrival' and ((p_route='tram:17' and p_direction=1) or (p_route='tram:19' and p_direction=0))
      and n<'2026-12-05 12:00:00+00'::timestamptz and p_end<='2026-12-05 12:00:00+00'::timestamptz),false) then return '{"ok":false,"error":"outside_pilot_scope"}'::jsonb; end if;
   if p_start is null or p_end is null or p_start<n-interval '2 hours' or p_start>n+interval '15 minutes' or p_end<=n or p_end<=p_start or p_end>p_start+interval '2 hours' then return '{"ok":false,"error":"outside_pilot_window"}'::jsonb; end if;
   if (select count(*) from public.sho_arrival_activations_v1 where state='armed' and expires_at>n)>=10 then return '{"ok":false,"error":"activation_limit"}'::jsonb; end if;
   if exists(select 1 from public.sho_arrival_activations_v1 where user_id=u and device_id=dev and profile_key='zsolt' and route_key=p_route and direction_id=p_direction and stop_id=p_stop and trigger_kind=p_trigger and state='armed' and expires_at>n) then return '{"ok":false,"error":"duplicate_active"}'::jsonb; end if;
   if exists(select 1 from public.sho_arrival_activations_v1 where id=p_id) then return '{"ok":false,"error":"activation_conflict"}'::jsonb; end if;
   actual_start:=greatest(n,p_start);
   insert into public.sho_arrival_activations_v1(id,user_id,profile_key,device_id,route_key,direction_id,stop_id,trigger_kind,armed_at,expires_at)
   values(p_id,u,'zsolt',dev,p_route,p_direction,p_stop,p_trigger,actual_start,p_end) returning * into a;
   if not exists(select 1 from cron.job where jobname='sho-arrival-controlled-v1' and active) then
    perform cron.schedule('sho-arrival-controlled-v1','15 seconds','select sho_arrival_control_private.tick_v1()');
   end if;
  end if;
 elsif a.id is null then
  return '{"ok":true,"state":"not_found"}'::jsonb;
 elsif p_action='cancel' and a.state='armed' then
  update public.sho_arrival_activations_v1 set state='cancelled' where id=a.id and state='armed' returning * into a;
  if a.id is null then select * into a from public.sho_arrival_activations_v1 where id=p_id and user_id=u and device_id=dev and profile_key='zsolt'; end if;
 end if;
 if a.state='armed' and a.expires_at<=n then
  update public.sho_arrival_activations_v1 set state='expired' where id=a.id and state='armed' returning * into a;
  if a.id is null then select * into a from public.sho_arrival_activations_v1 where id=p_id and user_id=u and device_id=dev and profile_key='zsolt'; end if;
 end if;
 if a.id is null then return '{"ok":true,"state":"not_found"}'::jsonb; end if;
 return pg_catalog.jsonb_build_object('ok',true,'id',a.id,'state',a.state,'armedAt',a.armed_at,'expiresAt',a.expires_at,'routeKey',a.route_key,'directionId',a.direction_id,'stopId',a.stop_id,'trigger',a.trigger_kind);
end $fn$;
revoke all on function sho_arrival_control_private.control_v2(text,text,uuid,text,text,timestamptz,timestamptz,text,integer) from public,anon,authenticated,service_role;
grant execute on function sho_arrival_control_private.control_v2(text,text,uuid,text,text,timestamptz,timestamptz,text,integer) to authenticated;
create or replace function public.sho_arrival_control_v2(p_action text,p_endpoint text,p_id uuid,p_stop text default null,p_trigger text default null,p_start timestamptz default null,p_end timestamptz default null,p_route text default null,p_direction integer default null)
returns jsonb language sql security invoker set search_path='' as $fn$
 select sho_arrival_control_private.control_v2(p_action,p_endpoint,p_id,p_stop,p_trigger,p_start,p_end,p_route,p_direction);
$fn$;
revoke all on function public.sho_arrival_control_v2(text,text,uuid,text,text,timestamptz,timestamptz,text,integer) from public,anon,authenticated,service_role;
grant execute on function public.sho_arrival_control_v2(text,text,uuid,text,text,timestamptz,timestamptz,text,integer) to authenticated;
