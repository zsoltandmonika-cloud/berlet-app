create table public.sho_live_credit_events_v1 (
 id uuid primary key,
 org_hash text not null check (org_hash ~ '^[0-9a-f]{64}$'),
 kind text not null check (kind in ('anchor','topup','adjustment')),
 anchor_id uuid references public.sho_live_credit_events_v1(id),
 amount_nano bigint not null check (amount_nano between -1000000000000 and 1000000000000),
 start_time bigint,
 cost_nano bigint,
 checked_at timestamptz,
 actor uuid not null,
 created_at timestamptz not null default now(),
 check ((kind='anchor' and anchor_id is null and amount_nano>=0 and start_time is not null and start_time%86400=0 and cost_nano is not null and checked_at is not null) or (kind in ('topup','adjustment') and anchor_id is not null and start_time is null and cost_nano is null and checked_at is null and amount_nano<>0 and (kind<>'topup' or amount_nano>0)))
);
create index sho_live_credit_events_org_anchor_idx on public.sho_live_credit_events_v1(org_hash,created_at desc,id) where kind='anchor';
create index sho_live_credit_events_adjust_idx on public.sho_live_credit_events_v1(org_hash,anchor_id);
alter table public.sho_live_credit_events_v1 enable row level security;
revoke all on public.sho_live_credit_events_v1 from public,anon,authenticated,service_role;
grant select,insert on public.sho_live_credit_events_v1 to service_role;