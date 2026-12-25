begin;

-- Preserve the stored net fee and previously posted charges.
alter table public.children
  add column admitted_on date,
  add column first_bill date,
  add column opening_period date not null default public.current_period(),
  add column second_phone text not null default '',
  add column discount bigint not null default 0 check(discount between 0 and 999999999999),
  add column opening_credit bigint not null default 0 check(opening_credit between 0 and 999999999999),
  add column leave_start date,
  add column leave_end date,
  add constraint valid_leave check ((leave_start is null and leave_end is null) or
    (leave_start is not null and leave_end is not null and leave_end>=leave_start));
-- Backfill without firing the legacy fee-generation trigger.
alter table public.children disable trigger children_bu;
alter table public.children disable trigger children_aw;
alter table public.children disable trigger audit_children;
update public.children set admitted_on=(created_at at time zone 'Asia/Tashkent')::date, first_bill=billing_from, opening_period=least(billing_from,date_trunc('month',created_at at time zone 'Asia/Tashkent')::date);
alter table public.children enable trigger children_bu;
alter table public.children enable trigger children_aw;
alter table public.children enable trigger audit_children;
alter table public.children alter admitted_on set not null, alter admitted_on set default public.local_today(),
  alter first_bill set not null, alter first_bill set default public.current_period();
grant insert(admitted_on,first_bill,second_phone,discount,opening_credit), update(second_phone,discount,opening_credit,leave_start,leave_end)
  on public.children to authenticated;

create table public.child_moves (
  id bigint generated always as identity primary key,
  child_id uuid not null references public.children on delete cascade,
  group_name text not null, effective_on date not null
);
create index child_moves_idx on public.child_moves(child_id,effective_on,id);
alter table public.child_moves enable row level security;
revoke all on public.child_moves from public,anon,authenticated;
grant select on public.child_moves to authenticated;
create policy moves_read on public.child_moves for select to authenticated using
  (exists(select 1 from public.children c where c.id=child_id));
insert into public.child_moves(child_id,group_name,effective_on)
  select c.id,g.name,c.admitted_on from public.children c join public.groups g on g.id=c.group_id;

create function private.track_group() returns trigger language plpgsql security definer set search_path='' as $$
begin
  if tg_op='INSERT' or old.group_id<>new.group_id then
    insert into public.child_moves(child_id,group_name,effective_on)
    select new.id,name,case when tg_op='INSERT' then new.admitted_on else greatest(new.admitted_on,public.local_today()) end
    from public.groups where id=new.group_id;
  end if;
  return new;
end $$;
create trigger child_move after insert or update of group_id on public.children for each row execute function private.track_group();

alter table public.payments add column method text not null default 'unknown'
  check(method in ('unknown','cash','card','transfer'));
create table public.cancelled_payments (
  id uuid primary key, child_id uuid not null references public.children on delete cascade,
  amount bigint not null, paid_on date not null, method text not null,
  reason text not null check(length(trim(reason)) between 3 and 300),
  cancelled_at timestamptz not null default now(), cancelled_by uuid not null,
  actor_name text not null
);
alter table public.cancelled_payments enable row level security;
revoke all on public.cancelled_payments from public,anon,authenticated;
grant select on public.cancelled_payments to authenticated;
create policy cancelled_read on public.cancelled_payments for select to authenticated using
  (private.can_child(child_id) and private.can_any_permission(array['children.view','reports.view']));

-- A closed day or month is immutable. Serialize closing and posting per organization.
create table public.finance_closes (
  org_id uuid not null references public.organizations on delete cascade,
  kind text not null check(kind in ('day','month')), period date not null,
  income bigint not null, expense bigint not null, cash bigint not null,
  actor_name text not null, closed_at timestamptz not null default now(),
  primary key(org_id,kind,period)
);
alter table public.finance_closes enable row level security;
revoke all on public.finance_closes from public,anon,authenticated;
grant select on public.finance_closes to authenticated;
create policy close_read on public.finance_closes for select to authenticated using
  (org_id=private.my_org() and private.has_permission('reports.view'));

create function private.postable(oid uuid,d date,monthly boolean default false) returns void
language plpgsql security definer set search_path='' as $$
begin
  perform pg_advisory_xact_lock(hashtextextended(oid::text,28));
  if exists(select from public.finance_closes where org_id=oid and
    ((kind='day' and not monthly and period=d) or
     (kind='month' and period>=date_trunc('month',d)::date))) then
    raise exception 'finance_closed';
  end if;
end $$;
revoke all on function private.postable(uuid,date,boolean) from public,anon,authenticated;

create function public.close_finance(scope text,day date,expected_income bigint,expected_expense bigint,expected_cash bigint)
returns void language plpgsql security definer set search_path='' as $$
declare oid uuid:=private.my_org(); until_date date; inc bigint; cost bigint; cash_total bigint;
begin
  if not coalesce(private.is_owner() and private.has_permission('reports.view'),false) or oid is null then
    raise insufficient_privilege;
  end if;
  if day is null or day>public.local_today() or scope not in ('day','month') or
    (scope='month' and (day>=public.current_period() or extract(day from day)<>1)) then raise exception 'invalid_period'; end if;
  until_date:=case when scope='day' then day+1 else (day+interval '1 month')::date end;
  perform private.postable(oid,day,scope='month');
  perform public.ensure_charges();
  select coalesce(sum(p.amount),0),coalesce(sum(p.amount) filter(where p.method='cash'),0) into inc,cash_total
    from public.payments p join public.children c on c.id=p.child_id where c.org_id=oid and p.paid_on>=day and p.paid_on<until_date;
  select coalesce(sum(amount),0) into cost from public.expenses where org_id=oid and spent_on>=day and spent_on<until_date;
  if (inc,cost,cash_total) is distinct from (expected_income,expected_expense,expected_cash) then raise exception 'totals_changed'; end if;
  insert into public.finance_closes(org_id,kind,period,income,expense,cash,actor_name)
    select oid,scope,day,inc,cost,cash_total,full_name from public.profiles where id=auth.uid();
end $$;

create function private.protect_finance() returns trigger language plpgsql security definer set search_path='' as $$
declare oid uuid; p public.payments; ch public.charges; why text; opening date;
begin
  if tg_table_name='expenses' then
    if tg_op<>'INSERT' then perform private.postable(old.org_id,old.spent_on); end if;
    if tg_op<>'DELETE' then perform private.postable(new.org_id,new.spent_on); end if;
  elsif tg_table_name='charges' then
    ch:=case when tg_op='DELETE' then old else new end;
    select org_id,opening_period into oid,opening from public.children where id=ch.child_id;
    if oid is not null and (tg_op<>'UPDATE' or old.amount<>new.amount) then perform private.postable(oid,case when ch.period=date '1970-01-01' then opening else ch.period end,true); end if;
  else
    p:=case when tg_op='DELETE' then old else new end;
    select org_id into oid from public.children where id=p.child_id;
    if oid is null then return null; end if;
    perform private.postable(oid,p.paid_on);
    if tg_op='INSERT' then
      if p.paid_on>public.local_today() then raise exception 'invalid_period'; end if;
      if exists(select from public.cancelled_payments where id=p.id) then raise exception 'cancelled_payment'; end if;
    elsif auth.uid() is not null then
      why:=nullif(trim(current_setting('crm.cancel_reason',true)),'');
      if why is null then raise exception 'reason_required'; end if;
      insert into public.cancelled_payments(id,child_id,amount,paid_on,method,reason,cancelled_by,actor_name)
        select p.id,p.child_id,p.amount,p.paid_on,p.method,why,auth.uid(),full_name from public.profiles where id=auth.uid();
    end if;
  end if;
  return null;
end $$;
create trigger protect_expenses after insert or delete or update of spent_on,amount,category,note on public.expenses for each row execute function private.protect_finance();
create trigger protect_payments after insert or delete on public.payments for each row execute function private.protect_finance();
create trigger protect_charges after insert or delete or update of amount on public.charges for each row execute function private.protect_finance();

create function public.cancel_payment(kid uuid,receipt uuid,reason text) returns void language plpgsql set search_path='' as $$
begin
  if length(trim(coalesce(reason,''))) not between 3 and 300 then raise exception 'reason_required'; end if;
  perform set_config('crm.cancel_reason',trim(reason),true);
  delete from public.payments where id=receipt and child_id=kid;
  if not found then raise insufficient_privilege; end if;
end $$;

create function public.receive_payment(kid uuid,receipt uuid,total bigint,day date,channel text,memo text)
returns void language plpgsql set search_path='' as $$
begin
  if channel not in ('cash','card','transfer') or total not between 1 and 999999999999 or length(memo)>500 then raise exception 'invalid_payment'; end if;
  insert into public.payments(id,child_id,amount,paid_on,method,note) values(receipt,kid,total,day,channel,memo)
    on conflict(id) do nothing;
  if not found and not exists(select from public.payments where id=receipt and child_id=kid and amount=total
    and paid_on=day and method=channel and note=memo and received_by=auth.uid()) then raise exception 'request_changed'; end if;
end $$;

create function private.enrollment_rules() returns trigger language plpgsql security definer set search_path='' as $$
begin
  if tg_op='INSERT' then
    if new.first_bill<date_trunc('month',new.admitted_on)::date or extract(day from new.first_bill)<>1
      or new.admitted_on<date '2000-01-01' then raise exception 'invalid_period'; end if;
    new.billing_from:=new.first_bill;
    -- Never apply an opening balance to a report before the admission month.
    new.opening_period:=date_trunc('month',new.admitted_on)::date;
    if new.opening_credit>0 and auth.uid() is not null and not coalesce(private.has_permission('children.manage'),false) then raise insufficient_privilege; end if;
  elsif old.status='left' and new.status='active' then
    new.billing_from:=greatest(new.first_bill,public.current_period());
  end if;
  if (tg_op='INSERT' and new.opening_credit>0) or (tg_op='UPDATE' and old.opening_credit<>new.opening_credit) then
    perform private.postable(new.org_id,new.opening_period,true);
  end if;
  return new;
end $$;
create trigger enrollment_rules before insert or update on public.children for each row execute function private.enrollment_rules();

-- Vacation waives only entire calendar months. Keep zero rows to freeze past waivers.
create or replace function private.fill_charges(cid uuid,fee bigint,from_period date) returns void
language sql security definer set search_path='' as $$
  insert into public.charges(child_id,period,amount)
  select cid,m::date,case when c.leave_start<=m::date and c.leave_end>=(m+interval '1 month - 1 day')::date then 0 else fee end
  from public.children c cross join generate_series(date_trunc('month',from_period),public.current_period(),interval '1 month') m
  where c.id=cid on conflict do nothing
$$;

create function private.apply_leave() returns trigger language plpgsql security definer set search_path='' as $$
declare d date:=public.current_period(); last_day date:=(d+interval '1 month - 1 day')::date;
begin
  if new.status='active' and new.leave_start<=d and new.leave_end>=last_day then
    update public.charges set amount=0 where child_id=new.id and period=d and amount<>0;
  elsif old.leave_start<=d and old.leave_end>=last_day and new.status='active' then
    update public.charges set amount=new.monthly_fee where child_id=new.id and period=d;
  end if;
  return new;
end $$;
create trigger vacation after update of leave_start,leave_end,monthly_fee on public.children for each row execute function private.apply_leave();

create function private.valid_attendance() returns trigger language plpgsql security definer set search_path='' as $$
begin
  if exists(select from public.children where id=new.child_id and
    (new.date<admitted_on or new.date between leave_start and leave_end)) then raise exception 'not_attending'; end if;
  return new;
end $$;
create trigger valid_attendance after insert on public.attendance for each row execute function private.valid_attendance();

-- Invoker functions keep the existing tenant, group, role and plan policies in force.
create function public.save_children(batch jsonb,editing boolean) returns void language plpgsql set search_path='' as $$
declare item jsonb; kid uuid; debt bigint; credit bigint; fee bigint; rebate bigint;
begin
  if jsonb_array_length(batch) not between 1 and 200 then raise exception 'invalid_batch'; end if;
  for item in select value from jsonb_array_elements(batch) loop
    kid:=(item->>'id')::uuid;
    debt:=coalesce((item->>'opening_debt')::bigint,0);
    credit:=coalesce((item->>'opening_credit')::bigint,0);
    rebate:=coalesce((item->>'discount')::bigint,0);
    fee:=(item->>'monthly_fee')::bigint-rebate;
    if fee<0 or debt<0 or (credit>0 and debt>0) then raise exception 'invalid_balance'; end if;
    if editing then
      update public.children set first_name=item->>'first_name',last_name=item->>'last_name',phone=item->>'phone',
        second_phone=coalesce(item->>'second_phone',''),group_id=(item->>'group_id')::uuid,monthly_fee=fee,
        discount=rebate,opening_credit=credit,leave_start=(item->>'leave_start')::date,leave_end=(item->>'leave_end')::date
        where id=kid;
      if not found then raise insufficient_privilege; end if;
    else
      insert into public.children(id,org_id,group_id,first_name,last_name,phone,second_phone,monthly_fee,discount,opening_credit,admitted_on,first_bill)
        values(kid,(item->>'org_id')::uuid,(item->>'group_id')::uuid,item->>'first_name',item->>'last_name',item->>'phone',
          coalesce(item->>'second_phone',''),fee,rebate,credit,(item->>'admitted_on')::date,(item->>'first_bill')::date);
    end if;
    if editing or debt>0 then perform public.set_opening_debt(kid,debt); end if;
  end loop;
end $$;

create function public.balances_at(period_start date) returns table(child_id uuid,debt bigint,current_due bigint,advance bigint)
language sql stable security invoker set search_path='' as $$
  with billed as (
    select c.child_id,coalesce(sum(amount) filter(where period<period_start),0) past,sum(amount) total
    from public.charges c join public.children kid on kid.id=c.child_id where period<=period_start and (period<>date '1970-01-01' or kid.opening_period<=period_start) group by c.child_id
  ), received as (
    select p.child_id,sum(amount) paid from public.payments p where paid_on<period_start+interval '1 month' group by p.child_id
  ), amounts as (
    select c.id,coalesce(b.past,0) past,coalesce(b.total,0) total,coalesce(r.paid,0)+case when c.opening_period<=period_start then c.opening_credit else 0 end paid
    from public.children c left join billed b on b.child_id=c.id left join received r on r.child_id=c.id
  )
  select id,greatest(past-paid,0)::bigint,(greatest(total-paid,0)-greatest(past-paid,0))::bigint,greatest(paid-total,0)::bigint from amounts
$$;
create or replace view public.child_balances with (security_invoker=true) as select * from public.balances_at(public.current_period());

revoke execute on function public.close_finance(text,date,bigint,bigint,bigint),public.save_children(jsonb,boolean),
  public.balances_at(date),public.cancel_payment(uuid,uuid,text),public.receive_payment(uuid,uuid,bigint,date,text,text) from public,anon;
grant execute on function public.close_finance(text,date,bigint,bigint,bigint),public.save_children(jsonb,boolean),
  public.balances_at(date),public.cancel_payment(uuid,uuid,text),public.receive_payment(uuid,uuid,bigint,date,text,text) to authenticated,service_role;
commit;
