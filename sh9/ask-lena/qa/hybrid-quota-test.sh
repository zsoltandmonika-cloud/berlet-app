#!/usr/bin/env bash
# Run only against the disposable CI postgres service. No network provider calls.
set -euo pipefail
: "${QA_PG:?Disposable CI container ID required}"
db(){ docker exec -i "$QA_PG" psql -X -v ON_ERROR_STOP=1 -U postgres -d postgres "$@"; }
db -c 'create role anon; create role authenticated; create role service_role;'
db < sh9/ask-lena/qa/hybrid-quota-candidate.sql
db <<'SQL'
insert into sho_hybrid_quota_private.budget(account_id,period_end,remaining,enabled) values
 ('qa-race','2099-01-01',4,true),
 ('qa-stale','2099-01-01',10,true),
 ('qa-disabled','2099-01-01',10,false);
do $$
begin
 if has_function_privilege('anon','public.sho_hybrid_quota_reserve_v1(text,date,integer,integer)','EXECUTE') or
    has_function_privilege('authenticated','public.sho_hybrid_quota_reserve_v1(text,date,integer,integer)','EXECUTE') or
    has_table_privilege('anon','sho_hybrid_quota_private.budget','SELECT') or
    has_table_privilege('authenticated','sho_hybrid_quota_private.budget','SELECT') or
    has_table_privilege('service_role','sho_hybrid_quota_private.budget','INSERT') then
   raise exception 'unexpected grant';
 end if;
end $$;
set role service_role;
do $$
begin
 if public.sho_hybrid_quota_reserve_v1('qa-unknown','2099-01-01',2,100) then raise exception 'unknown account granted'; end if;
 if public.sho_hybrid_quota_reserve_v1('qa-race','2098-01-01',2,100) then raise exception 'unknown period granted'; end if;
 if public.sho_hybrid_quota_reserve_v1('qa-disabled','2099-01-01',2,100) then raise exception 'disabled granted'; end if;
 if public.sho_hybrid_quota_reserve_v1('qa-race','2099-01-01',-1,100) then raise exception 'negative granted'; end if;
 if not public.sho_hybrid_quota_reserve_v1('qa-stale','2099-01-01',2,3) then raise exception 'available quota denied'; end if;
 if public.sho_hybrid_quota_reserve_v1('qa-stale','2099-01-01',2,100) then raise exception 'stale provider balance refilled ledger'; end if;
end $$;
reset role;
SQL
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
pids=()
for i in $(seq 1 8); do
  (db -Atq -c "set role service_role; select public.sho_hybrid_quota_reserve_v1('qa-race','2099-01-01',2,4);" > "$tmp/$i") &
  pids+=("$!")
done
for pid in "${pids[@]}"; do wait "$pid"; done
allowed=$(grep -hxc t "$tmp"/* | awk '{n+=$1} END{print n+0}')
denied=$(grep -hxc f "$tmp"/* | awk '{n+=$1} END{print n+0}')
test "$allowed" = 2 && test "$denied" = 6
test "$(db -Atq -c "select remaining from sho_hybrid_quota_private.budget where account_id='qa-race'")" = 0
test "$(db -Atq -c "select remaining from sho_hybrid_quota_private.budget where account_id='qa-stale'")" = 1
echo 'PASS: PostgreSQL concurrent reservation 2 allowed / 6 denied, balance 0, stale balance cannot refill, unknown and unauthorized paths denied.'
