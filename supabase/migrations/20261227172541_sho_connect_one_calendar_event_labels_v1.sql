create table public.sho_connect_one_calendar_event_labels (
  profile_key text not null references public.hh_profiles(profile_key) on delete cascade,
  provider text not null check (provider in ('gmail','outlook','m365')),
  connection_id uuid not null,
  event_id text not null check (
    length(event_id) between 1 and 512
    and event_id = btrim(event_id)
    and event_id !~ '[[:cntrl:]]'
  ),
  assigned_to text not null check (assigned_to in ('zsolt','monika','shared')),
  label text not null default '' check (
    length(label) <= 60
    and label !~ '[[:cntrl:]]'
  ),
  color text not null check (color ~ '^#[0-9A-Fa-f]{6}$'),
  updated_at timestamptz not null default now(),
  updated_by uuid not null default auth.uid() references auth.users(id),
  primary key (profile_key, provider, connection_id, event_id)
);

create index sho_connect_one_calendar_event_labels_profile_assignee_idx
  on public.sho_connect_one_calendar_event_labels (profile_key, assigned_to, updated_at desc);

alter table public.sho_connect_one_calendar_event_labels enable row level security;

revoke all on table public.sho_connect_one_calendar_event_labels from public, anon, authenticated;
grant select, insert, update, delete on table public.sho_connect_one_calendar_event_labels to authenticated;

create policy sho_co_calendar_labels_read
  on public.sho_connect_one_calendar_event_labels
  for select to authenticated
  using (
    exists (
      select 1
      from public.hh_profile_access a
      where a.user_id = (select auth.uid())
        and a.profile_key = sho_connect_one_calendar_event_labels.profile_key
    )
  );

create policy sho_co_calendar_labels_insert
  on public.sho_connect_one_calendar_event_labels
  for insert to authenticated
  with check (
    updated_by = (select auth.uid())
    and exists (
      select 1
      from public.hh_profile_access a
      where a.user_id = (select auth.uid())
        and a.profile_key = sho_connect_one_calendar_event_labels.profile_key
    )
  );

create policy sho_co_calendar_labels_update
  on public.sho_connect_one_calendar_event_labels
  for update to authenticated
  using (
    exists (
      select 1
      from public.hh_profile_access a
      where a.user_id = (select auth.uid())
        and a.profile_key = sho_connect_one_calendar_event_labels.profile_key
    )
  )
  with check (
    updated_by = (select auth.uid())
    and exists (
      select 1
      from public.hh_profile_access a
      where a.user_id = (select auth.uid())
        and a.profile_key = sho_connect_one_calendar_event_labels.profile_key
    )
  );

create policy sho_co_calendar_labels_delete
  on public.sho_connect_one_calendar_event_labels
  for delete to authenticated
  using (
    exists (
      select 1
      from public.hh_profile_access a
      where a.user_id = (select auth.uid())
        and a.profile_key = sho_connect_one_calendar_event_labels.profile_key
    )
  );

comment on table public.sho_connect_one_calendar_event_labels is
  'SHO Connect One profile-scoped presentation metadata for provider calendar events. Does not modify provider calendar records.';
