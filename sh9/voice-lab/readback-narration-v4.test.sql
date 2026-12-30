-- Synthetic disposable PostgreSQL only. No account data or provider calls.
\set ON_ERROR_STOP on
begin;
do $$
begin
 if has_function_privilege('anon','public.sho_voice_narration_claim_v4(uuid,uuid,text,bigint,timestamptz,integer)','EXECUTE')
 or has_function_privilege('authenticated','public.sho_voice_narration_claim_v4(uuid,uuid,text,bigint,timestamptz,integer)','EXECUTE')
 or not has_function_privilege('service_role','public.sho_voice_narration_claim_v4(uuid,uuid,text,bigint,timestamptz,integer)','EXECUTE')
 then raise exception 'incorrect function grants'; end if;
 if not (select relrowsecurity from pg_class where oid='public.sho_voice_readback_claim_v2'::regclass)
 then raise exception 'RLS missing'; end if;
end $$;
set local role service_role;
do $$
declare
 owner_id_fixture constant uuid:='00000000-0000-4000-8000-000000000001';
 req1 constant uuid:='00000000-0000-4000-8000-000000000011';
 req2 constant uuid:='00000000-0000-4000-8000-000000000012';
 req3 constant uuid:='00000000-0000-4000-8000-000000000013';
 req4 constant uuid:='00000000-0000-4000-8000-000000000014';
 req5 constant uuid:='00000000-0000-4000-8000-000000000015';
begin
 if public.sho_voice_narration_claim_v4(req1,owner_id_fixture,'z',349999999,now(),60)<>'credit_gate_failed' then raise exception 'reserve floor'; end if;
 if public.sho_voice_narration_claim_v4(req1,owner_id_fixture,'z',900000000,now(),120)<>'credit_gate_failed' then raise exception 'duration'; end if;
 if public.sho_voice_narration_claim_v4(req1,owner_id_fixture,'m',900000000,now(),60)<>'credit_gate_failed' then raise exception 'profile'; end if;
 if public.sho_voice_narration_claim_v4(req1,owner_id_fixture,null,900000000,now(),60)<>'credit_gate_failed' then raise exception 'null profile'; end if;
 if public.sho_voice_narration_claim_v4(req1,owner_id_fixture,'z',900000000,now()-interval '11 minutes',60)<>'credit_gate_failed' then raise exception 'stale'; end if;
 if public.sho_voice_narration_claim_v4(req1,owner_id_fixture,'z',900000000,now()+interval '31 seconds',60)<>'credit_gate_failed' then raise exception 'future'; end if;
 if public.sho_voice_readback_claim_v2(req1,owner_id_fixture,'m',300000000,now())<>'claimed' then raise exception 'legacy input claim'; end if;
 if public.sho_voice_narration_claim_v4(req2,owner_id_fixture,'z',900000000,now(),60)<>'voice_busy' then raise exception 'v4 must respect v2 active claim'; end if;
 update public.sho_voice_readback_claim_v2 set status='failed',completed_at=now() where request_id=req1;
 if public.sho_voice_narration_claim_v4(req2,owner_id_fixture,'z',399999999,now(),60)<>'credit_gate_failed' then raise exception 'failed legacy reserve retained'; end if;
 if public.sho_voice_narration_claim_v4(req2,owner_id_fixture,'z',400000000,now(),60)<>'claimed' then raise exception 'v4 exact threshold'; end if;
 if (select reserved_nano from public.sho_voice_readback_claim_v2 where request_id=req2)<>100000000 then raise exception 'v4 stored reserve'; end if;
 if public.sho_voice_readback_claim_v2(req3,owner_id_fixture,'m',900000000,now())<>'voice_busy' then raise exception 'v2 must respect v4 active claim'; end if;
 if public.sho_voice_narration_claim_v4(req2,owner_id_fixture,'z',900000000,now(),60)<>'request_already_claimed' then raise exception 'duplicate'; end if;
 update public.sho_voice_readback_claim_v2 set status='completed',completed_at=now(),usage_seconds=18 where request_id=req2;
 if public.sho_voice_readback_claim_v2(req3,owner_id_fixture,'m',449999999,now())<>'credit_gate_failed' then raise exception 'legacy counts v4 reserve'; end if;
 if public.sho_voice_readback_claim_v2(req3,owner_id_fixture,'m',450000000,now())<>'claimed' then raise exception 'legacy unchanged threshold'; end if;
 update public.sho_voice_readback_claim_v2 set claimed_at=now()-interval '3 minutes' where request_id=req3;
 if public.sho_voice_narration_claim_v4(req4,owner_id_fixture,'z',550000000,now(),60)<>'claimed' then raise exception 'stale claim expires'; end if;
 if (select status from public.sho_voice_readback_claim_v2 where request_id=req3)<>'expired' then raise exception 'expiry missing'; end if;
 if public.sho_voice_narration_claim_v4(req5,owner_id_fixture,'z',900000000,now(),60)<>'voice_busy' then raise exception 'global one-active'; end if;
 if (select count(*) from public.sho_voice_readback_claim_v2 where status='generating')<>1 then raise exception 'active uniqueness'; end if;
end $$;
rollback;
select 'PASS: shared v2/v4 credit reserve, grants, expiry and profile guards' as result;
