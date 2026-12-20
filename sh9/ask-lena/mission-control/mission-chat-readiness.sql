-- CR-023 phase B: owner-only readiness RPC and private realtime publication.
-- Channels remain closed until the real reply path and release gate are proven.
begin;
create function public.sho_mc_chat_readiness(p_mission_id text)
returns table(accepting boolean, ready_until timestamptz, server_now timestamptz)
language sql stable security invoker set search_path='' as $$
 select c.accepting_messages and c.worker_ready_until>statement_timestamp(),
        c.worker_ready_until,statement_timestamp()
 from sho_mc_realtime_private.chat_channels c
 where c.owner_id=(select auth.uid()) and c.mission_id=p_mission_id
$$;
revoke all on function public.sho_mc_chat_readiness(text) from public,anon,authenticated;
grant execute on function public.sho_mc_chat_readiness(text) to authenticated;
alter publication supabase_realtime add table public.sho_mc_chat_messages;
commit;
