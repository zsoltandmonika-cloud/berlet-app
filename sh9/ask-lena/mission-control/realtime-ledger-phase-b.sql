-- R3a phase B, applied to existing HealthHub-Core on owner approval.
-- Empty ledger and no registered owners: no event subscriptions enabled.
begin;
do $$ begin
 if exists(select 1 from sho_mc_realtime_private.owners) or exists(select 1 from public.sho_mc_realtime_events) then
  raise exception 'MC_ACTIVATION_REQUIRES_EMPTY_LEDGER';
 end if;
end $$;
alter publication supabase_realtime add table public.sho_mc_realtime_events;
commit;
