-- Tenant-specific expense categories, personnel, recurring liabilities and cash payments.
begin;

create table public.expense_categories (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  name text not null check (length(trim(name)) between 1 and 80),
  kind text not null default 'general' check (kind in ('general', 'salary')),
  active boolean not null default true,
  unique (id, org_id),
  check (kind <> 'salary' or active)
);
create unique index expense_category_name on public.expense_categories(org_id, lower(trim(name)));
create unique index expense_salary_category on public.expense_categories(org_id) where kind = 'salary';

create function private.seed_expense_categories(oid uuid) returns void
language sql security definer set search_path = '' as $$
  insert into public.expense_categories (org_id, name, kind)
  select oid, v.name, v.kind from (values
    ('Oziq-ovqat', 'general'), ('Oylik maosh', 'salary'), ('Kommunal', 'general'),
    ('Ijara', 'general'), ('Jihoz va o''yinchoq', 'general'), ('Xo''jalik mollari', 'general'),
    ('Ta''mirlash', 'general'), ('Transport', 'general'), ('Boshqa', 'general')
  ) v(name, kind)
  on conflict do nothing
$$;
create function private.seed_org_expenses() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform private.seed_expense_categories(new.id);
  return new;
end
$$;
create trigger seed_org_expenses after insert on public.organizations
for each row execute function private.seed_org_expenses();
select private.seed_expense_categories(id) from public.organizations;

-- Keep old labels and cash entries intact, importing any tenant-specific legacy labels.
insert into public.expense_categories(org_id, name)
select distinct on (org_id, lower(trim(category))) org_id, trim(category)
from public.expenses where length(trim(category)) between 1 and 80
order by org_id, lower(trim(category)), trim(category)
on conflict do nothing;

create table public.employees (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  profile_id uuid unique references public.profiles(id) on delete set null,
  full_name text not null check (length(trim(full_name)) between 1 and 150),
  position text not null check (length(trim(position)) between 1 and 80),
  monthly_salary bigint not null default 0 check (monthly_salary between 0 and 999999999999),
  pay_day smallint not null default 1 check (pay_day between 1 and 31),
  starts_month date not null default public.current_period() check (extract(day from starts_month) = 1),
  active boolean not null default true,
  unique (id, org_id)
);
create index on public.employees(org_id);
insert into public.employees(org_id, profile_id, full_name, position)
select org_id, id, full_name, 'Tarbiyachi' from public.profiles where role = 'teacher';

create table public.recurring_expenses (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  category_id uuid not null,
  name text not null check (length(trim(name)) between 1 and 150),
  monthly_amount bigint not null check (monthly_amount between 1 and 999999999999),
  due_day smallint not null check (due_day between 1 and 31),
  starts_month date not null default public.current_period() check (extract(day from starts_month) = 1),
  active boolean not null default true,
  unique(id, org_id),
  foreign key(category_id, org_id) references public.expense_categories(id, org_id)
);
create index on public.recurring_expenses(org_id);

create table public.expense_dues (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  employee_id uuid,
  recurring_id uuid,
  category_id uuid not null,
  label text not null,
  period date not null check (extract(day from period) = 1),
  due_on date not null,
  expected bigint not null check (expected between 1 and 999999999999),
  check ((employee_id is null) <> (recurring_id is null)),
  check (date_trunc('month', due_on)::date = period),
  unique(id, org_id),
  unique(employee_id, period),
  unique(recurring_id, period),
  foreign key(employee_id, org_id) references public.employees(id, org_id),
  foreign key(recurring_id, org_id) references public.recurring_expenses(id, org_id),
  foreign key(category_id, org_id) references public.expense_categories(id, org_id)
);
create index on public.expense_dues(org_id, period);

alter table public.expenses add column category_id uuid,
  add column due_id uuid,
  add column request_id uuid,
  add foreign key(category_id, org_id) references public.expense_categories(id, org_id),
  add foreign key(due_id, org_id) references public.expense_dues(id, org_id),
  add check (due_id is null or category_id is not null);
create unique index expense_payment_request on public.expenses(org_id, request_id, due_id) where due_id is not null;
create index on public.expenses(due_id);
-- Backfill IDs without changing the original category label. Avoid creating audit entries for a migration.
alter table public.expenses disable trigger audit_expenses;
update public.expenses e set category_id = c.id
from public.expense_categories c where c.org_id = e.org_id and lower(trim(e.category)) = lower(trim(c.name));
alter table public.expenses enable trigger audit_expenses;

-- Monthly snapshots survive later changes in salary, plan price, or staff status.
create function private.fill_employee_due(e public.employees) returns void
language sql security definer set search_path = '' as $$
  insert into public.expense_dues(org_id, employee_id, category_id, label, period, due_on, expected)
  select e.org_id, e.id, c.id, e.full_name, m::date,
    least(m::date + (e.pay_day - 1), (m + interval '1 month - 1 day')::date), e.monthly_salary
  from generate_series(e.starts_month::timestamp, public.current_period()::timestamp, interval '1 month') m
  join public.expense_categories c on c.org_id = e.org_id and c.kind = 'salary'
  where e.active and e.monthly_salary > 0
  on conflict(employee_id, period) do nothing
$$;
create function private.fill_recurring_due(r public.recurring_expenses) returns void
language sql security definer set search_path = '' as $$
  insert into public.expense_dues(org_id, recurring_id, category_id, label, period, due_on, expected)
  select r.org_id, r.id, r.category_id, r.name, m::date,
    least(m::date + (r.due_day - 1), (m + interval '1 month - 1 day')::date), r.monthly_amount
  from generate_series(r.starts_month::timestamp, public.current_period()::timestamp, interval '1 month') m
  where r.active
  on conflict(recurring_id, period) do nothing
$$;
create function public.ensure_expense_dues() returns void
language plpgsql security definer set search_path = '' as $$
declare e public.employees; r public.recurring_expenses;
begin
  if not private.is_owner() then raise exception 'not allowed' using errcode = '42501'; end if;
  for e in select * from public.employees where org_id = private.my_org() and active order by id for share loop
    perform private.fill_employee_due(e);
  end loop;
  for r in select * from public.recurring_expenses where org_id = private.my_org() and active order by id for share loop
    perform private.fill_recurring_due(r);
  end loop;
end
$$;

create function private.employee_before_update() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform private.fill_employee_due(old);
  if not old.active and new.active then
    new.starts_month := public.current_period();
  elsif old.monthly_salary = 0 and new.monthly_salary > 0 then
    new.starts_month := greatest(old.starts_month, public.current_period());
  else
    new.starts_month := old.starts_month;
  end if;
  return new;
end
$$;
create trigger employee_before_update before update on public.employees
for each row execute function private.employee_before_update();
create function private.recurring_before_update() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform private.fill_recurring_due(old);
  if not old.active and new.active then new.starts_month := public.current_period();
  else new.starts_month := old.starts_month;
  end if;
  return new;
end
$$;
create trigger recurring_before_update before update on public.recurring_expenses
for each row execute function private.recurring_before_update();

-- Login profiles and payroll records are independent: support staff need no login.
create function private.sync_employee_profile() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'DELETE' then
    update public.employees set active = false, profile_id = null where profile_id = old.id;
    return old;
  end if;
  if new.role = 'teacher' then
    insert into public.employees(org_id, profile_id, full_name, position)
    values (new.org_id, new.id, new.full_name, 'Tarbiyachi')
    on conflict(profile_id) do update set full_name = excluded.full_name;
  end if;
  return new;
end
$$;
create trigger sync_employee_profile after insert or update of full_name on public.profiles
for each row execute function private.sync_employee_profile();
create trigger archive_employee_profile before delete on public.profiles
for each row execute function private.sync_employee_profile();

-- Category label is a snapshot; direct legacy inserts continue to work.
create function private.expense_category_snapshot() returns trigger
language plpgsql security definer set search_path = '' as $$
declare c public.expense_categories;
begin
  if new.category_id is not null and (tg_op = 'INSERT' or new.category_id is distinct from old.category_id) then
    select * into c from public.expense_categories where id = new.category_id and org_id = new.org_id;
    if not found or (not c.active and new.due_id is null) then
      raise exception 'category unavailable' using errcode = '23514';
    end if;
    new.category := c.name;
  end if;
  return new;
end
$$;
create trigger expense_category_snapshot before insert or update on public.expenses
for each row execute function private.expense_category_snapshot();

create function private.recurring_category_check() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.active and not exists (select 1 from public.expense_categories
    where id = new.category_id and org_id = new.org_id and active and kind = 'general') then
    raise exception 'category unavailable' using errcode = '23514';
  end if;
  return new;
end
$$;
create trigger recurring_category_check before insert or update on public.recurring_expenses
for each row execute function private.recurring_category_check();
create function private.category_before_update() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if not new.active and exists(select 1 from public.recurring_expenses where category_id = old.id and active) then
    raise exception 'category used by recurring payment' using errcode = '23514';
  end if;
  return new;
end
$$;
create trigger category_before_update before update on public.expense_categories
for each row execute function private.category_before_update();

create view public.expense_due_balances with (security_invoker = true) as
select d.*, c.name as category, coalesce(p.paid, 0)::bigint as paid,
  greatest(d.expected - coalesce(p.paid, 0), 0)::bigint as remaining
from public.expense_dues d join public.expense_categories c on c.id = d.category_id
left join lateral (select sum(e.amount) as paid from public.expenses e where e.due_id = d.id) p on true;

-- Partial advances or batch settlement are atomic and cannot overpay under concurrent requests.
create function public.pay_expense_dues(due_ids uuid[], payment_amount bigint, payment_date date, payment_note text, payment_request uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare d public.expense_dues; remaining bigint; amount_to_pay bigint; matched int := 0; oid uuid := private.my_org();
begin
  if not private.is_owner() then raise exception 'not allowed' using errcode = '42501'; end if;
  if coalesce(cardinality(due_ids),0) = 0 or cardinality(due_ids) > 500
    or payment_request is null or payment_date is null or payment_date > public.local_today()
    or (payment_amount is not null and (cardinality(due_ids) <> 1 or payment_amount <= 0)) then
    raise exception 'invalid payment' using errcode = '22023';
  end if;
  for d in select * from public.expense_dues where org_id = oid and id = any(due_ids) order by id for update loop
    matched := matched + 1;
    if exists(select 1 from public.expenses where org_id = oid and due_id = d.id and request_id = payment_request) then
      continue;
    end if;
    select d.expected - coalesce(sum(amount),0) into remaining from public.expenses where due_id = d.id;
    amount_to_pay := coalesce(payment_amount, remaining);
    if amount_to_pay = 0 and payment_amount is null then continue; end if;
    if amount_to_pay <= 0 or amount_to_pay > remaining then
      raise exception 'payment exceeds remaining' using errcode = '22023';
    end if;
    insert into public.expenses(org_id, category_id, category, due_id, request_id, amount, spent_on, note)
    values (oid, d.category_id, '', d.id, payment_request, amount_to_pay, payment_date,
      d.label || ' | ' || to_char(d.period, 'YYYY-MM') || case when coalesce(trim(payment_note),'') <> '' then ' | ' || trim(payment_note) else '' end);
  end loop;
  if matched <> (select count(distinct x) from unnest(due_ids) x) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
end
$$;

-- Variable monthly bills can be corrected for this month without changing other snapshots.
create function public.adjust_expense_due(due uuid, new_amount bigint) returns void
language plpgsql security definer set search_path = '' as $$
declare d public.expense_dues; paid bigint;
begin
  if not private.is_owner() then raise exception 'not allowed' using errcode = '42501'; end if;
  select * into d from public.expense_dues where id = due and org_id = private.my_org() for update;
  if not found then raise exception 'not allowed' using errcode = '42501'; end if;
  select coalesce(sum(amount),0) into paid from public.expenses where due_id = d.id;
  if new_amount is null or new_amount < greatest(paid,1) or new_amount > 999999999999 then
    raise exception 'amount below paid' using errcode = '22023';
  end if;
  update public.expense_dues set expected = new_amount where id = d.id;
end
$$;

alter table public.expense_categories enable row level security;
alter table public.employees enable row level security;
alter table public.recurring_expenses enable row level security;
alter table public.expense_dues enable row level security;
create policy expense_categories_owner on public.expense_categories for all to authenticated
using ((select private.is_owner()) and org_id = (select private.my_org()))
with check ((select private.is_owner()) and org_id = (select private.my_org()));
create policy employees_owner on public.employees for all to authenticated
using ((select private.is_owner()) and org_id = (select private.my_org()))
with check ((select private.is_owner()) and org_id = (select private.my_org()));
create policy recurring_owner on public.recurring_expenses for all to authenticated
using ((select private.is_owner()) and org_id = (select private.my_org()))
with check ((select private.is_owner()) and org_id = (select private.my_org()));
create policy expense_dues_owner on public.expense_dues for select to authenticated
using ((select private.is_owner()) and org_id = (select private.my_org()));
revoke all on public.expense_categories, public.employees, public.recurring_expenses, public.expense_dues, public.expense_due_balances from anon, authenticated;
grant select on public.expense_categories, public.employees, public.recurring_expenses, public.expense_dues, public.expense_due_balances to authenticated;
grant insert(org_id,name) on public.expense_categories to authenticated;
grant update(name,active) on public.expense_categories to authenticated;
grant insert(org_id,full_name,position,monthly_salary,pay_day,starts_month) on public.employees to authenticated;
grant update(full_name,position,monthly_salary,pay_day,active) on public.employees to authenticated;
grant insert(org_id,category_id,name,monthly_amount,due_day,starts_month) on public.recurring_expenses to authenticated;
grant update(category_id,name,monthly_amount,due_day,active) on public.recurring_expenses to authenticated;
-- Only the RPC may attach payments to liabilities or idempotency keys.
revoke insert, update on public.expenses from authenticated;
grant insert(org_id,amount,spent_on,category,note,category_id) on public.expenses to authenticated;
grant update(amount,spent_on,category,note,category_id) on public.expenses to authenticated;
-- Updating linked cash entries directly would bypass the balance lock.
create function private.guard_linked_expense() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if old.due_id is not null then
    perform 1 from public.expense_dues where id = old.due_id for update;
    if tg_op = 'UPDATE' then raise exception 'linked expense cannot be edited' using errcode = '42501'; end if;
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end
$$;
create trigger guard_linked_expense before update or delete on public.expenses
for each row execute function private.guard_linked_expense();

grant all on public.expense_categories, public.employees, public.recurring_expenses, public.expense_dues to service_role;
grant select on public.expense_due_balances to service_role;
revoke execute on function private.seed_expense_categories(uuid), private.seed_org_expenses(), private.fill_employee_due(public.employees),
  private.fill_recurring_due(public.recurring_expenses), private.employee_before_update(), private.recurring_before_update(),
  private.sync_employee_profile(), private.expense_category_snapshot(), private.recurring_category_check(), private.category_before_update(), private.guard_linked_expense() from public, anon, authenticated;
revoke execute on function public.ensure_expense_dues(), public.pay_expense_dues(uuid[],bigint,date,text,uuid), public.adjust_expense_due(uuid,bigint) from public, anon;
grant execute on function public.ensure_expense_dues(), public.pay_expense_dues(uuid[],bigint,date,text,uuid), public.adjust_expense_due(uuid,bigint) to authenticated;
-- Request-level deduplication for manual expenses; legacy inserts are still accepted.
create unique index expense_manual_request on public.expenses(org_id, request_id)
where due_id is null and request_id is not null;
create function public.add_manual_expense(selected_category uuid, expense_amount bigint, expense_date date, expense_note text, expense_request uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare oid uuid := private.my_org(); c public.expense_categories;
begin
  if not private.is_owner() then raise exception 'not allowed' using errcode = '42501'; end if;
  if expense_amount is null or expense_amount not between 1 and 999999999999
    or expense_request is null or expense_date is null or expense_date > public.local_today() then
    raise exception 'invalid payment' using errcode = '22023';
  end if;
  if exists(select 1 from public.expenses where org_id=oid and request_id=expense_request and due_id is null) then return; end if;
  select * into c from public.expense_categories where id=selected_category and org_id=oid and active and kind='general' for share;
  if not found then raise exception 'category unavailable' using errcode = '23514'; end if;
  insert into public.expenses(org_id,category_id,category,request_id,amount,spent_on,note)
  values (oid,c.id,c.name,expense_request,expense_amount,expense_date,coalesce(expense_note,''))
  on conflict (org_id,request_id) where due_id is null and request_id is not null do nothing;
end
$$;
revoke execute on function public.add_manual_expense(uuid,bigint,date,text,uuid) from public, anon;
grant execute on function public.add_manual_expense(uuid,bigint,date,text,uuid) to authenticated;

commit;
