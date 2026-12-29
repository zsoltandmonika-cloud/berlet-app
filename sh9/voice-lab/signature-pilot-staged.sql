-- STAGED ONLY. Review backup/restore readiness before applying as a migration.
-- Not a second billing ledger: permanent, global, one-attempt pilot latch only.
begin;
create table public.sho_signature_voice_pilot_v1 (
 pilot text primary key check (pilot = 'rebel-lena-signature-v2'),
 owner_id uuid not null,
 status text not null check (status in ('generating','completed','failed')),
 claimed_at timestamptz not null default now(),
 completed_at timestamptz,
 usage_seconds numeric check (usage_seconds >= 0),
 check ((status='generating' and completed_at is null and usage_seconds is null)
 or (status='completed' and completed_at is not null and usage_seconds is not null)
 or (status='failed' and completed_at is not null and usage_seconds is null))
);
alter table public.sho_signature_voice_pilot_v1 enable row level security;
revoke all on public.sho_signature_voice_pilot_v1 from public, anon, authenticated, service_role;
grant select,insert,update on public.sho_signature_voice_pilot_v1 to service_role;
commit;
