-- Additive one-shot activation/outbox. No changes to existing tables, no cron, no sends.
create table public.sho_arrival_activations_v1 (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references auth.users(id) on delete cascade,
 profile_key text not null check (profile_key in ('zsolt','monika')),
 device_id uuid not null references public.sho_push_devices_v3(id) on delete cascade,
 route_key text not null check (length(route_key) between 1 and 160),
 direction_id smallint not null check (direction_id in (0,1)),
 stop_id text not null check (length(stop_id) between 1 and 160),
 trigger_kind text not null check (trigger_kind in ('approach','arrival')),
 armed_at timestamptz not null,
 expires_at timestamptz not null check (expires_at > armed_at and expires_at <= armed_at + interval '2 hours'),
 state text not null default 'armed' check (state in ('armed','claimed','provider-accepted','revoked','expired','failed','uncertain','cancelled')),
 event_key text check (length(event_key) between 1 and 1000),
 observed_at timestamptz,
 claimed_at timestamptz,
 delivery_expires_at timestamptz,
 foreign key (profile_key,user_id) references public.hh_profile_access(profile_key,user_id) on delete cascade,
 check ((event_key is null and observed_at is null and claimed_at is null and delivery_expires_at is null)
 or (event_key is not null and observed_at is not null and claimed_at is not null and delivery_expires_at is not null)),
 check (state <> 'armed' or event_key is null)
);
alter table public.sho_arrival_activations_v1 enable row level security;
revoke all on public.sho_arrival_activations_v1 from public, anon, authenticated;
grant select,insert,update,delete on public.sho_arrival_activations_v1 to service_role;
create index sho_arrival_activations_v1_active_idx on public.sho_arrival_activations_v1 (expires_at,armed_at) where state='armed';

-- The atomic UPDATE is also the durable one-shot outbox claim.
-- At-most-once send attempt: an uncertain delivery is not automatically retried.
create function public.sho_arrival_claim_v1(
 p_id uuid,p_event_key text,p_observed_at timestamptz,p_delivery_expires_at timestamptz
) returns uuid language sql security invoker set search_path = '' as $$
 update public.sho_arrival_activations_v1 a
 set state='claimed',event_key=p_event_key,observed_at=p_observed_at,
     claimed_at=statement_timestamp(),delivery_expires_at=p_delivery_expires_at
 where a.id=p_id and a.state='armed' and a.event_key is null
   and a.armed_at<=statement_timestamp() and a.expires_at>statement_timestamp()
   and p_observed_at>=a.armed_at and p_observed_at<=statement_timestamp()
   and p_observed_at>=statement_timestamp()-interval '30 seconds'
   and p_delivery_expires_at>statement_timestamp()
   and p_delivery_expires_at<=least(a.expires_at,p_observed_at+interval '60 seconds')
   and length(p_event_key) between 1 and 1000
   and exists (select 1 from public.sho_push_devices_v3 d
       where d.id=a.device_id and d.user_id=a.user_id and d.profile_key=a.profile_key
       and d.enabled and d.last_test_at is not null)
   and exists (select 1 from public.hh_profile_access h
       where h.user_id=a.user_id and h.profile_key=a.profile_key)
 returning a.id
$$;
revoke all on function public.sho_arrival_claim_v1(uuid,text,timestamptz,timestamptz) from public,anon,authenticated;
grant execute on function public.sho_arrival_claim_v1(uuid,text,timestamptz,timestamptz) to service_role;
