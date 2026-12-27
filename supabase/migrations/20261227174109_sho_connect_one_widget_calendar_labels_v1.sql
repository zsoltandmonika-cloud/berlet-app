alter table public.sho_connect_one_calendar_event_labels
  add column if not exists event_start timestamptz;

create index if not exists sho_connect_one_calendar_event_labels_profile_start_idx
  on public.sho_connect_one_calendar_event_labels (profile_key, event_start)
  where event_start is not null;

create or replace function public.sho_connect_one_widget_calendar_labels_v1(
  p_profile text,
  p_key_hash text,
  p_show_titles boolean,
  p_show_details boolean
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_show_titles boolean;
  v_rows jsonb;
begin
  if p_profile not in ('z','m') or p_key_hash !~ '^[0-9a-f]{64}$' then
    return pg_catalog.jsonb_build_object('authorized', false, 'rows', '[]'::jsonb);
  end if;

  select d.show_titles into v_show_titles
  from sho_connect_one_private.widget_devices d
  where d.profile = p_profile
    and d.key_hash = p_key_hash
    and d.expires_at > pg_catalog.now()
  order by d.expires_at desc
  limit 1;

  if not found then
    return pg_catalog.jsonb_build_object('authorized', false, 'rows', '[]'::jsonb);
  end if;

  select coalesce(
    pg_catalog.jsonb_agg(
      pg_catalog.jsonb_build_object(
        'connection_id', l.connection_id,
        'provider', l.provider,
        'event_id', l.event_id,
        'event_start', l.event_start,
        'assigned_to', l.assigned_to,
        'label', case when v_show_titles and coalesce(p_show_titles,false) and coalesce(p_show_details,false) then l.label else '' end,
        'color', l.color
      ) order by l.event_start nulls last
    ),
    '[]'::jsonb
  ) into v_rows
  from public.sho_connect_one_calendar_event_labels l
  where l.profile_key = case when p_profile='z' then 'zsolt' else 'monika' end;

  return pg_catalog.jsonb_build_object('authorized', true, 'rows', v_rows);
end;
$$;

revoke all on function public.sho_connect_one_widget_calendar_labels_v1(text,text,boolean,boolean) from public, anon, authenticated;
grant execute on function public.sho_connect_one_widget_calendar_labels_v1(text,text,boolean,boolean) to service_role;

comment on function public.sho_connect_one_widget_calendar_labels_v1(text,text,boolean,boolean) is
  'Returns profile-scoped Connect One event color metadata only to a currently paired widget device whose SHA-256 key hash matches; event labels are consent-gated.';
