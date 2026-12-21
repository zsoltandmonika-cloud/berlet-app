create table sho_lena2_private.ulc_v1_hold (
 id uuid primary key default gen_random_uuid(),
 uid uuid not null,
 profile text not null check (profile in ('zsolt','monika')),
 reserved bigint not null check (reserved between 1 and 500000000),
 actual bigint check (actual >= 0),
 created_at timestamptz not null default now()
);
alter table sho_lena2_private.ulc_v1_hold enable row level security;
revoke all on sho_lena2_private.ulc_v1_hold from public, anon, authenticated;
create function public.sho_lena_ulc_v1_guard(p_uid uuid,p_profile text,p_op text,p_id uuid default null,p_amount bigint default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare h sho_lena2_private.ulc_v1_hold%rowtype;
 account_spent bigint; all_spent bigint; committed bigint; pending bigint; remaining bigint;
begin
 if not exists(select 1 from public.hh_profile_access where user_id=p_uid and profile_key=p_profile) then return jsonb_build_object('ok',false,'denied',true);end if;
 perform pg_catalog.pg_advisory_xact_lock(1797633001);
 select spent into account_spent from sho_lena2_private.account where uid=p_uid and secret_ref is not null;
 if not found then return jsonb_build_object('ok',false,'ready',false);end if;
 if p_op='settle' then
  select * into h from sho_lena2_private.ulc_v1_hold where id=p_id and uid=p_uid and profile=p_profile for update;
  if not found or p_amount is null or p_amount<0 or p_amount>1000000000000 then return jsonb_build_object('ok',false);end if;
  if h.actual is null then
   update sho_lena2_private.ulc_v1_hold set actual=p_amount where id=h.id;
   h.actual:=p_amount;
   update sho_lena2_private.account set spent=spent+p_amount where uid=p_uid returning spent into account_spent;
  elsif h.actual<>p_amount then return jsonb_build_object('ok',false);end if;
 elsif p_op not in ('status','reserve') then return jsonb_build_object('ok',false);
 end if;
 select coalesce(sum(spent),0) into all_spent from sho_lena2_private.account;
 select coalesce(sum(coalesce(actual,reserved)),0),coalesce(sum(reserved) filter (where actual is null),0)
 into committed,pending from sho_lena2_private.ulc_v1_hold;
 remaining:=greatest(0,least(500000000-committed,4500000000-all_spent-pending));
 if exists(select 1 from sho_lena2_private.ulc_v1_hold where actual>reserved) then remaining:=0;end if;
 if p_op='reserve' then
  if p_amount is null or p_amount<1 or p_amount>remaining then return jsonb_build_object('ok',false,'spent',account_spent,'pilotRemaining',remaining);end if;
  insert into sho_lena2_private.ulc_v1_hold(uid,profile,reserved) values(p_uid,p_profile,p_amount) returning * into h;
  remaining:=remaining-p_amount;
 end if;
 return jsonb_build_object('ok',true,'id',h.id,'spent',account_spent,'pilotRemaining',remaining,'overrun',coalesce(h.actual>h.reserved,false));
end $$;
revoke all on function public.sho_lena_ulc_v1_guard(uuid,text,text,uuid,bigint) from public,anon,authenticated;
grant execute on function public.sho_lena_ulc_v1_guard(uuid,text,text,uuid,bigint) to service_role;
