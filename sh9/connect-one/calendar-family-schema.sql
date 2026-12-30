-- Family dates are shared only between the two profiles of the same authenticated owner.
-- No seed, names or private dates belong in source control.
create table public.sho_connect_one_family_dates_v1 (
 id uuid primary key default gen_random_uuid(),
 owner_user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
 kind text not null check (kind in ('birthday','nameday')),
 label text not null check (length(btrim(label)) between 1 and 100 and label=btrim(label)),
 month_day text not null check (month_day ~ '^(?:(?:01|03|05|07|08|10|12)-(?:0[1-9]|[12][0-9]|3[01])|(?:04|06|09|11)-(?:0[1-9]|[12][0-9]|30)|02-(?:0[1-9]|[12][0-9]))$'),
 created_at timestamptz not null default now(),
 unique(owner_user_id,kind,label,month_day)
);
alter table public.sho_connect_one_family_dates_v1 enable row level security;
alter table public.sho_connect_one_family_dates_v1 force row level security;
revoke all on public.sho_connect_one_family_dates_v1 from public,anon,authenticated,service_role;
grant select,insert,delete on public.sho_connect_one_family_dates_v1 to authenticated;
grant update(kind,label,month_day) on public.sho_connect_one_family_dates_v1 to authenticated;
create policy co_family_owner on public.sho_connect_one_family_dates_v1 for all to authenticated
using (owner_user_id=(select auth.uid()) and exists(select 1 from public.hh_profile_access a where a.user_id=(select auth.uid()) and a.profile_key='monika') and exists(select 1 from public.hh_profile_access a where a.user_id=(select auth.uid()) and a.profile_key='zsolt'))
with check (owner_user_id=(select auth.uid()) and exists(select 1 from public.hh_profile_access a where a.user_id=(select auth.uid()) and a.profile_key='monika') and exists(select 1 from public.hh_profile_access a where a.user_id=(select auth.uid()) and a.profile_key='zsolt'));
