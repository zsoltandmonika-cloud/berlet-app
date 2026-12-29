-- Applied migration reference, not a second migration.
create table public.sho_connect_one_voice_lab_v1 (
 voice text primary key check (voice in ('marin','cedar')),
 owner_id uuid not null,
 status text not null check (status in ('generating','ready','failed')),
 claimed_at timestamptz not null default now(),
 completed_at timestamptz,
 payload jsonb,
 error_code text,
 check ((status='ready' and payload is not null and completed_at is not null and jsonb_typeof(payload)='object' and length(payload->>'audioBase64') between 6400 and 2560100 and payload->>'voice'=voice) or (status='generating' and payload is null and completed_at is null) or (status='failed' and payload is null and completed_at is not null))
);
alter table public.sho_connect_one_voice_lab_v1 enable row level security;
revoke all on public.sho_connect_one_voice_lab_v1 from public, anon, authenticated;
grant select,insert,update on public.sho_connect_one_voice_lab_v1 to service_role;
