-- QA candidate only. Do not apply to production until all shared-key consumers
-- are migrated and the release gate approves. No account IDs or secrets are seeded.
begin;
create schema sho_hybrid_quota_private;
revoke all on schema sho_hybrid_quota_private from public, anon, authenticated;
grant usage on schema sho_hybrid_quota_private to service_role;
create table sho_hybrid_quota_private.budget (
 account_id text not null,
 period_end date not null,
 remaining integer not null check (remaining >= 0),
 enabled boolean not null default false,
 primary key(account_id,period_end)
);
alter table sho_hybrid_quota_private.budget enable row level security;
revoke all on sho_hybrid_quota_private.budget from public, anon, authenticated, service_role;
grant select, update(remaining) on sho_hybrid_quota_private.budget to service_role;
create policy quota_service_read on sho_hybrid_quota_private.budget for select to service_role using (true);
create policy quota_service_consume on sho_hybrid_quota_private.budget for update to service_role using (true) with check (true);
-- Service-role only; SECURITY INVOKER. The trusted administrator seeds one period
-- using the real free plan balance only after all old requests have drained.
-- No refill/reset, no INSERT, no refund from the reservation call.
create function public.sho_hybrid_quota_reserve_v1(p_account_id text,p_period_end date,p_count integer,p_observed_remaining integer)
returns boolean language plpgsql security invoker set search_path = '' as $$
begin
 if p_account_id is null or p_account_id = '' or p_period_end is null or
    p_period_end <= current_date or p_count is null or p_count <= 0 or
    p_observed_remaining is null or p_observed_remaining < p_count then
   return false;
 end if;
 -- Atomic row update: concurrent sessions re-evaluate the current row on lock release.
 update sho_hybrid_quota_private.budget
 set remaining=least(remaining,p_observed_remaining)-p_count
 where account_id=p_account_id and period_end=p_period_end and enabled
   and least(remaining,p_observed_remaining)>=p_count;
 return found;
end;
$$;
revoke all on function public.sho_hybrid_quota_reserve_v1(text,date,integer,integer) from public, anon, authenticated;
grant execute on function public.sho_hybrid_quota_reserve_v1(text,date,integer,integer) to service_role;
commit;
