-- Isolated operational claim records, not another balance ledger. No content or audio.
begin;
create table public.sho_voice_readback_claim_v2 (
 request_id uuid primary key,
 owner_id uuid not null,
 profile text not null check(profile in ('z','m')),
 status text not null check(status in ('generating','completed','failed','expired')),
 claimed_at timestamptz not null default now(),
 completed_at timestamptz,
 usage_seconds numeric check(usage_seconds>=0),
 reserved_nano bigint not null default 50000000 check(reserved_nano=50000000)
);
alter table public.sho_voice_readback_claim_v2 enable row level security;
revoke all on public.sho_voice_readback_claim_v2 from public,anon,authenticated,service_role;
grant select,insert,update on public.sho_voice_readback_claim_v2 to service_role;
create unique index sho_voice_readback_one_active_v2 on public.sho_voice_readback_claim_v2 ((true)) where status='generating';
create index sho_voice_readback_recent_v2 on public.sho_voice_readback_claim_v2(claimed_at);
-- Serialize claim and conservative reserve across both profiles. The ledger remains authoritative.
create function public.sho_voice_readback_claim_v2(p_request uuid,p_owner uuid,p_profile text,p_remaining_nano bigint,p_checked_at timestamptz)
returns text language plpgsql security invoker set search_path='' as $$
declare recent_nano bigint;
begin
 if p_request is null or p_owner is null or p_profile not in ('z','m') or p_remaining_nano is null or p_checked_at is null or abs(extract(epoch from (now()-p_checked_at)))>600 then return 'credit_gate_failed'; end if;
 perform pg_catalog.pg_advisory_xact_lock(126190582,2);
 if exists(select 1 from public.sho_voice_readback_claim_v2 where request_id=p_request) then return 'request_already_claimed'; end if;
 update public.sho_voice_readback_claim_v2 set status='expired',completed_at=now() where status='generating' and claimed_at<now()-interval '2 minutes';
 if exists(select 1 from public.sho_voice_readback_claim_v2 where status='generating') then return 'voice_busy'; end if;
 select coalesce(sum(reserved_nano),0) into recent_nano from public.sho_voice_readback_claim_v2 where claimed_at>=now()-interval '1 hour';
 -- Provider billing may lag. Reserve all recent attempts, including uncertain failures.
 -- $0.05 reservation per bounded 30s transport, against published $0.05/min rate;
 -- conservative extra allowance, not a quoted actual cost or a billing hard cap.
 if p_remaining_nano<250000000+recent_nano+50000000 then return 'credit_gate_failed'; end if;
 insert into public.sho_voice_readback_claim_v2(request_id,owner_id,profile,status) values(p_request,p_owner,p_profile,'generating');
 return 'claimed';
end;
$$;
revoke all on function public.sho_voice_readback_claim_v2(uuid,uuid,text,bigint,timestamptz) from public,anon,authenticated;
grant execute on function public.sho_voice_readback_claim_v2(uuid,uuid,text,bigint,timestamptz) to service_role;
commit;
