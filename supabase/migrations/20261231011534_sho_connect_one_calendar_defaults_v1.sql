-- Generic schema only. Owner-specific configuration is seeded privately, never in the public repository.
create table public.sho_connect_one_calendar_defaults_v1 (
 profile_key text primary key references public.hh_profiles(profile_key) on delete cascade,
 provider text not null check (provider in ('gmail','outlook','m365')),
 address text not null check (char_length(address) between 3 and 254 and address=lower(btrim(address)) and address ~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$')
);
alter table public.sho_connect_one_calendar_defaults_v1 enable row level security;
revoke all on public.sho_connect_one_calendar_defaults_v1 from public, anon, authenticated;
grant select on public.sho_connect_one_calendar_defaults_v1 to authenticated;
create policy co_calendar_default_read on public.sho_connect_one_calendar_defaults_v1 for select to authenticated using (
 exists (select 1 from public.hh_profile_access a where a.user_id=(select auth.uid()) and a.profile_key=sho_connect_one_calendar_defaults_v1.profile_key)
);
