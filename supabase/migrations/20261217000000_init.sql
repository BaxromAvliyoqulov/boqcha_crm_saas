-- Bog'cha CRM: jadvallar, ruxsatlar (RLS) va hisob-kitob.

create schema if not exists private;

create table public.organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  created_at timestamptz not null default now()
);

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  org_id uuid not null references public.organizations (id) on delete cascade,
  role text not null check (role in ('owner', 'teacher')),
  full_name text not null,
  login text not null unique,
  can_take_payments boolean not null default false,
  created_at timestamptz not null default now()
);

create table public.groups (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  name text not null check (length(trim(name)) > 0),
  unique (id, org_id),
  unique (org_id, name)
);

create table public.group_staff (
  group_id uuid not null references public.groups (id) on delete cascade,
  profile_id uuid not null references public.profiles (id) on delete cascade,
  primary key (group_id, profile_id)
);

-- O'zbekiston vaqti bo'yicha bugun va joriy oy.
create function public.local_today() returns date
language sql stable set search_path = ''
as $$ select (now() at time zone 'Asia/Tashkent')::date $$;

create function public.current_period() returns date
language sql stable set search_path = ''
as $$ select date_trunc('month', public.local_today())::date $$;

create table public.children (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  group_id uuid not null,
  first_name text not null check (length(trim(first_name)) > 0),
  last_name text not null check (length(trim(last_name)) > 0),
  phone text not null default '',
  photo_path text,
  monthly_fee bigint not null default 0 check (monthly_fee >= 0),
  status text not null default 'active' check (status in ('active', 'left')),
  -- Badal shu oydan boshlab hisoblanadi. Bola qaytsa, qaytgan oyiga suriladi.
  billing_from date not null default public.current_period(),
  consent_given_at timestamptz,
  created_at timestamptz not null default now(),
  foreign key (group_id, org_id) references public.groups (id, org_id)
);
create index on public.children (org_id, group_id);

create table public.child_faces (
  id bigint generated always as identity primary key,
  child_id uuid not null references public.children (id) on delete cascade,
  embedding real[] not null check (array_length(embedding, 1) = 128)
);
create index on public.child_faces (child_id);

-- Yozuv bor = bola kelgan.
create table public.attendance (
  child_id uuid not null references public.children (id) on delete cascade,
  date date not null default public.local_today(),
  method text not null check (method in ('face', 'manual')),
  marked_by uuid default auth.uid() references public.profiles (id) on delete set null,
  marked_at timestamptz not null default now(),
  primary key (child_id, date)
);
create index on public.attendance (date);

create table public.charges (
  child_id uuid not null references public.children (id) on delete cascade,
  period date not null,
  amount bigint not null check (amount >= 0),
  primary key (child_id, period)
);

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  child_id uuid not null references public.children (id) on delete cascade,
  amount bigint not null check (amount > 0),
  paid_on date not null default public.local_today(),
  note text not null default '',
  received_by uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);
create index on public.payments (child_id);
create index on public.payments (paid_on);

create table public.expenses (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  amount bigint not null check (amount > 0),
  spent_on date not null default public.local_today(),
  category text not null,
  note text not null default '',
  created_by uuid default auth.uid() references public.profiles (id) on delete set null
);
create index on public.expenses (org_id, spent_on);

create table public.audit_log (
  id bigint generated always as identity primary key,
  org_id uuid not null references public.organizations (id) on delete cascade,
  actor uuid,
  action text not null,
  table_name text not null,
  data jsonb not null,
  at timestamptz not null default now()
);

-- Ruxsat yordamchilari (API orqali ko'rinmaydigan sxemada).
create function private.my_org() returns uuid
language sql stable security definer set search_path = ''
as $$ select org_id from public.profiles where id = auth.uid() $$;

create function private.is_owner() returns boolean
language sql stable security definer set search_path = ''
as $$ select exists (select 1 from public.profiles where id = auth.uid() and role = 'owner') $$;

create function private.can_group(gid uuid) returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.groups g join public.profiles p on p.org_id = g.org_id
    where g.id = gid and p.id = auth.uid()
      and (p.role = 'owner' or exists (
        select 1 from public.group_staff s where s.group_id = g.id and s.profile_id = p.id))
  )
$$;

create function private.can_child(cid uuid) returns boolean
language sql stable security definer set search_path = ''
as $$ select exists (select 1 from public.children c where c.id = cid and private.can_group(c.group_id)) $$;

create function private.can_pay() returns boolean
language sql stable security definer set search_path = ''
as $$ select exists (select 1 from public.profiles where id = auth.uid() and (role = 'owner' or can_take_payments)) $$;

-- Badal: yetishmayotgan oylarni joriy oygacha yozadi.
create function private.fill_charges(cid uuid, fee bigint, from_period date) returns void
language sql security definer set search_path = ''
as $$
  insert into public.charges (child_id, period, amount)
  select cid, m::date, fee
  from generate_series(date_trunc('month', from_period), public.current_period(), interval '1 month') m
  on conflict do nothing
$$;

create function public.ensure_charges() returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'not authenticated';
  end if;
  perform private.fill_charges(c.id, c.monthly_fee, c.billing_from)
  from public.children c
  where c.org_id = private.my_org() and c.status = 'active';
end
$$;

create function private.children_before_update() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  -- O'zgarishdan oldingi oylar eski miqdorda qotiriladi.
  if old.status = 'active' then
    perform private.fill_charges(old.id, old.monthly_fee, old.billing_from);
  end if;
  if old.status = 'left' and new.status = 'active' then
    new.billing_from := public.current_period();
  end if;
  -- Badal hali kiritilmagan bo'lsa, joriy oyga ham yangi miqdor qo'yiladi.
  if old.monthly_fee = 0 and new.monthly_fee > 0 then
    update public.charges set amount = new.monthly_fee
    where child_id = old.id and period = public.current_period();
  end if;
  return new;
end
$$;
create trigger children_bu before update on public.children
for each row execute function private.children_before_update();

create function private.children_after_write() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if new.status = 'active' then
    perform private.fill_charges(new.id, new.monthly_fee, new.billing_from);
  else
    -- Chiqarilgan bolaning yuz ma'lumoti saqlanmaydi.
    delete from public.child_faces where child_id = new.id;
  end if;
  return null;
end
$$;
create trigger children_aw after insert or update on public.children
for each row execute function private.children_after_write();

create function private.audit() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  r jsonb := to_jsonb(case when tg_op = 'DELETE' then old else new end);
  org uuid := coalesce((r ->> 'org_id')::uuid,
    (select org_id from public.children where id = (r ->> 'child_id')::uuid),
    private.my_org());
begin
  -- Tashkilot o'chirilayotganda yozuv qoldirilmaydi.
  if exists (select 1 from public.organizations where id = org) then
    insert into public.audit_log (org_id, actor, action, table_name, data)
    values (org, auth.uid(), tg_op, tg_table_name, r);
  end if;
  return null;
end
$$;
create trigger audit_payments after insert or update or delete on public.payments
for each row execute function private.audit();
create trigger audit_expenses after insert or update or delete on public.expenses
for each row execute function private.audit();
create trigger audit_children after insert or update or delete on public.children
for each row execute function private.audit();

-- Qarz = o'tgan oylar badali - barcha to'lovlar. Joriy oy hali qarz emas.
create view public.child_balances with (security_invoker = true) as
select
  c.id as child_id,
  greatest(ch.past - p.paid, 0)::bigint as debt,
  (greatest(ch.past + ch.current - p.paid, 0) - greatest(ch.past - p.paid, 0))::bigint as current_due,
  greatest(p.paid - ch.past - ch.current, 0)::bigint as advance
from public.children c
cross join lateral (
  select
    coalesce(sum(amount) filter (where period < public.current_period()), 0) as past,
    coalesce(sum(amount) filter (where period = public.current_period()), 0) as current
  from public.charges where child_id = c.id
) ch
cross join lateral (
  select coalesce(sum(amount), 0) as paid from public.payments where child_id = c.id
) p;

-- RLS
alter table public.organizations enable row level security;
alter table public.profiles enable row level security;
alter table public.groups enable row level security;
alter table public.group_staff enable row level security;
alter table public.children enable row level security;
alter table public.child_faces enable row level security;
alter table public.attendance enable row level security;
alter table public.charges enable row level security;
alter table public.payments enable row level security;
alter table public.expenses enable row level security;
alter table public.audit_log enable row level security;

create policy org_select on public.organizations for select to authenticated
  using (id = (select private.my_org()));

-- Profil yaratish va o'zgartirish faqat serverdagi maxfiy kalit orqali.
create policy profiles_select on public.profiles for select to authenticated
  using (org_id = (select private.my_org()));

create policy groups_select on public.groups for select to authenticated
  using (private.can_group(id));
create policy groups_insert on public.groups for insert to authenticated
  with check ((select private.is_owner()) and org_id = (select private.my_org()));
create policy groups_update on public.groups for update to authenticated
  using ((select private.is_owner()) and org_id = (select private.my_org()))
  with check ((select private.is_owner()) and org_id = (select private.my_org()));
create policy groups_delete on public.groups for delete to authenticated
  using ((select private.is_owner()) and org_id = (select private.my_org()));

create policy staff_select on public.group_staff for select to authenticated
  using (private.can_group(group_id));
create policy staff_insert on public.group_staff for insert to authenticated
  with check ((select private.is_owner()) and private.can_group(group_id)
    and exists (select 1 from public.profiles p where p.id = profile_id and p.org_id = (select private.my_org())));
create policy staff_delete on public.group_staff for delete to authenticated
  using ((select private.is_owner()) and private.can_group(group_id));

create policy children_select on public.children for select to authenticated
  using (private.can_group(group_id));
create policy children_insert on public.children for insert to authenticated
  with check (org_id = (select private.my_org()) and private.can_group(group_id));
create policy children_update on public.children for update to authenticated
  using ((select private.is_owner()) and org_id = (select private.my_org()))
  with check ((select private.is_owner()) and org_id = (select private.my_org()));
create policy children_delete on public.children for delete to authenticated
  using ((select private.is_owner()) and org_id = (select private.my_org()));

create policy faces_select on public.child_faces for select to authenticated
  using (private.can_child(child_id));
create policy faces_insert on public.child_faces for insert to authenticated
  with check (private.can_child(child_id));
create policy faces_delete on public.child_faces for delete to authenticated
  using (private.can_child(child_id));

create policy attendance_select on public.attendance for select to authenticated
  using (private.can_child(child_id));
create policy attendance_insert on public.attendance for insert to authenticated
  with check (private.can_child(child_id) and marked_by = (select auth.uid())
    and ((select private.is_owner()) or date = public.local_today()));
create policy attendance_delete on public.attendance for delete to authenticated
  using (private.can_child(child_id) and ((select private.is_owner()) or date = public.local_today()));

create policy charges_select on public.charges for select to authenticated
  using (private.can_child(child_id));

create policy payments_select on public.payments for select to authenticated
  using (private.can_child(child_id));
create policy payments_insert on public.payments for insert to authenticated
  with check (private.can_child(child_id) and (select private.can_pay()) and received_by = (select auth.uid()));
create policy payments_delete on public.payments for delete to authenticated
  using (private.can_child(child_id) and (select private.is_owner()));

create policy expenses_all on public.expenses for all to authenticated
  using ((select private.is_owner()) and org_id = (select private.my_org()))
  with check ((select private.is_owner()) and org_id = (select private.my_org()));

create policy audit_select on public.audit_log for select to authenticated
  using ((select private.is_owner()) and org_id = (select private.my_org()));

-- Data API huquqlari
revoke all on all tables in schema public from anon, authenticated;
grant usage on schema public, private to authenticated;
grant select on all tables in schema public to authenticated;
grant insert, update, delete on public.groups, public.expenses to authenticated;
-- Bolada faqat shu ustunlarni ilova yozadi (qolganini baza o'zi boshqaradi).
grant insert (id, org_id, group_id, first_name, last_name, phone, monthly_fee) on public.children to authenticated;
grant update (group_id, first_name, last_name, phone, monthly_fee, status) on public.children to authenticated;
grant delete on public.children to authenticated;
grant insert, delete on public.group_staff, public.child_faces, public.attendance, public.payments to authenticated;
grant all on all tables in schema public to service_role;

revoke execute on all functions in schema private from public;
grant execute on function private.my_org(), private.is_owner(), private.can_group(uuid),
  private.can_child(uuid), private.can_pay() to authenticated;
revoke execute on function public.ensure_charges() from public, anon;
grant execute on function public.ensure_charges() to authenticated;

-- Rasm yo'lini yozish: tarbiyachi ham o'z guruhidagi bolaga qo'ya oladi.
create function public.set_child_photo(cid uuid, path text) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if not coalesce(private.can_child(cid)
      and path like private.my_org()::text || '/' || cid::text || '/%', false) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  update public.children set photo_path = path, consent_given_at = coalesce(consent_given_at, now())
  where id = cid and status = 'active';
end
$$;
revoke execute on function public.set_child_photo(uuid, text) from public, anon;
grant execute on function public.set_child_photo(uuid, text) to authenticated;

-- Bola rasmlari: yopiq bucket, yo'l = <org_id>/<child_id>/photo.jpg
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('photos', 'photos', false, 2097152, array['image/jpeg']);

create policy photos_select on storage.objects for select to authenticated
  using (bucket_id = 'photos' and exists (
    select 1 from public.children c where c.id::text = (storage.foldername(name))[2]));
create policy photos_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'photos' and (storage.foldername(name))[1] = (select private.my_org())::text
    and exists (select 1 from public.children c where c.id::text = (storage.foldername(name))[2]));
create policy photos_delete on storage.objects for delete to authenticated
  using (bucket_id = 'photos' and (storage.foldername(name))[1] = (select private.my_org())::text
    and (select private.is_owner()));
