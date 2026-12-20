-- Tenant-defined roles, scoped page and action permissions; owners retain immutable access.
begin;
create table public.access_roles (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  name text not null check (length(trim(name)) between 1 and 80),
  system_key text,
  group_scope text not null default 'assigned' check(group_scope in ('all','assigned')),
  permissions text[] not null default '{}',
  active boolean not null default true,
  unique(id,org_id),
  unique(org_id,system_key),
  check (system_key is null or active),
  check (array_position(permissions,null) is null and permissions <@ array['dashboard.view','attendance.view','children.view','groups.view','staff.view','expenses.view','reports.view','attendance.manage','children.create','children.manage','children.face','payments.receive','payments.delete','groups.manage','staff.manage','expenses.add','expenses.delete','expenses.categories','expenses.recurring','expenses.settle','reports.export']::text[]),
  check (group_scope = 'all' or not (permissions && array['dashboard.view','reports.view','groups.manage','staff.view'])),
  check ((not ('attendance.manage'=any(permissions)) or 'attendance.view'=any(permissions))
    and (not ('children.create'=any(permissions)) or 'children.view'=any(permissions))
    and (not ('children.manage'=any(permissions)) or 'children.view'=any(permissions))
    and (not ('children.face'=any(permissions)) or 'children.view'=any(permissions))
    and (not ('payments.receive'=any(permissions)) or 'children.view'=any(permissions))
    and (not ('payments.delete'=any(permissions)) or 'children.view'=any(permissions))
    and (not ('groups.manage'=any(permissions)) or 'groups.view'=any(permissions))
    and (not ('staff.manage'=any(permissions)) or 'staff.view'=any(permissions))
    and (not ('expenses.add'=any(permissions)) or 'expenses.view'=any(permissions))
    and (not ('expenses.delete'=any(permissions)) or 'expenses.view'=any(permissions))
    and (not ('expenses.categories'=any(permissions)) or 'expenses.view'=any(permissions))
    and (not ('expenses.recurring'=any(permissions)) or 'expenses.view'=any(permissions))
    and (not ('expenses.settle'=any(permissions)) or 'expenses.view'=any(permissions))
    and (not ('reports.export'=any(permissions)) or 'reports.view'=any(permissions)))
);
create unique index access_role_name on public.access_roles(org_id,lower(trim(name)));

create function private.seed_access_roles(oid uuid) returns void
language sql security definer set search_path='' as $$
  insert into public.access_roles(org_id,name,system_key,group_scope,permissions)
  values
    (oid,'Admin','admin','all',array['dashboard.view','attendance.view','children.view','groups.view','staff.view','expenses.view','reports.view','attendance.manage','children.create','children.manage','children.face','payments.receive','payments.delete','groups.manage','staff.manage','expenses.add','expenses.delete','expenses.categories','expenses.recurring','expenses.settle','reports.export']::text[]),
    (oid,'Mudira','director','all',array['dashboard.view','attendance.view','children.view','groups.view','staff.view','expenses.view','reports.view','attendance.manage','children.create','children.manage','children.face','payments.receive','groups.manage','staff.manage','expenses.add','expenses.recurring','expenses.settle','reports.export']::text[]),
    (oid,'Hisobchi','accountant','all',array['dashboard.view','children.view','payments.receive','payments.delete','expenses.view','expenses.add','expenses.delete','expenses.categories','expenses.recurring','expenses.settle','reports.view','reports.export']::text[]),
    (oid,'Tarbiyachi','teacher','assigned',array['attendance.view','attendance.manage','children.view','children.create','children.face']::text[]),
    (oid,'Tarbiyachi + to''lov','teacher_payments','assigned',array['attendance.view','attendance.manage','children.view','children.create','children.face','payments.receive']::text[] )
  on conflict do nothing
$$;
create function private.seed_org_roles() returns trigger
language plpgsql security definer set search_path='' as $$
begin perform private.seed_access_roles(new.id); return new; end
$$;
create trigger seed_org_roles after insert on public.organizations for each row execute function private.seed_org_roles();
select private.seed_access_roles(id) from public.organizations;

alter table public.profiles add column access_role_id uuid,
  add foreign key(access_role_id,org_id) references public.access_roles(id,org_id);
update public.profiles p set access_role_id=r.id
from public.access_roles r
where p.role='teacher' and p.org_id=r.org_id and r.system_key=case when p.can_take_payments then 'teacher_payments' else 'teacher' end;

create function private.default_staff_role() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if new.role='teacher' and new.access_role_id is null then
    select id into new.access_role_id from public.access_roles where org_id=new.org_id
      and system_key=case when new.can_take_payments then 'teacher_payments' else 'teacher' end;
  end if;
  return new;
end
$$;
create trigger default_staff_role before insert on public.profiles for each row execute function private.default_staff_role();

create function private.has_permission(permission text) returns boolean
language sql stable security definer set search_path='' as $$
  select exists (
    select 1 from public.profiles p left join public.access_roles r on r.id=p.access_role_id and r.org_id=p.org_id
    where p.id=auth.uid() and p.access_enabled and (p.role='owner' or (r.active and permission=any(r.permissions)))
  )
$$;
create function private.can_any_permission(permissions text[]) returns boolean
language sql stable security definer set search_path='' as $$
  select exists(select 1 from unnest(permissions) p where private.has_permission(p))
$$;
create or replace function private.can_group(gid uuid) returns boolean
language sql stable security definer set search_path='' as $$
  select exists (
    select 1 from public.groups g join public.profiles p on p.org_id=g.org_id
    left join public.access_roles r on r.id=p.access_role_id and r.org_id=p.org_id
    where g.id=gid and p.id=auth.uid() and p.access_enabled and (p.role='owner' or
      (r.active and (r.group_scope='all' or exists(select 1 from public.group_staff s where s.group_id=g.id and s.profile_id=p.id))))
  )
$$;
create or replace function private.can_pay() returns boolean
language sql stable security definer set search_path='' as $$ select private.has_permission('payments.receive') $$;

create function public.my_access() returns jsonb
language sql stable security definer set search_path='' as $$
  select jsonb_build_object('role_name',case when p.role='owner' then 'Egasi' else coalesce(r.name,'Rol belgilanmagan') end,
    'permissions',case when p.role='owner' then to_jsonb(array['dashboard.view','attendance.view','children.view','groups.view','staff.view','expenses.view','reports.view','attendance.manage','children.create','children.manage','children.face','payments.receive','payments.delete','groups.manage','staff.manage','expenses.add','expenses.delete','expenses.categories','expenses.recurring','expenses.settle','reports.export']::text[]) else coalesce(to_jsonb(r.permissions),'[]'::jsonb) end,
    'group_scope',case when p.role='owner' then 'all' else coalesce(r.group_scope,'assigned') end)
  from public.profiles p left join public.access_roles r on r.id=p.access_role_id and r.org_id=p.org_id and r.active
  where p.id=auth.uid() and p.access_enabled
$$;

create function private.role_before_update() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if not new.active and exists(select 1 from public.profiles where access_role_id=old.id) then
    raise exception 'role in use' using errcode='23514';
  end if;
  return new;
end
$$;
create trigger role_before_update before update on public.access_roles for each row execute function private.role_before_update();
create function private.role_after_update() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  update public.profiles set can_take_payments=access_enabled and ('payments.receive'=any(new.permissions))
  where access_role_id=new.id and org_id=new.org_id;
  return null;
end
$$;
create trigger role_after_update after update of permissions on public.access_roles for each row execute function private.role_after_update();

alter table public.access_roles enable row level security;
create policy access_roles_read on public.access_roles for select to authenticated
using (org_id=(select private.my_org()) and (select private.has_permission('staff.view')));
create policy access_roles_create on public.access_roles for insert to authenticated
with check (org_id=(select private.my_org()) and (select private.is_owner()));
create policy access_roles_edit on public.access_roles for update to authenticated
using (org_id=(select private.my_org()) and (select private.is_owner()))
with check (org_id=(select private.my_org()) and (select private.is_owner()));
revoke all on public.access_roles from anon,authenticated;
grant select on public.access_roles to authenticated;
grant insert(org_id,name,group_scope,permissions),update(name,group_scope,permissions,active) on public.access_roles to authenticated;
grant all on public.access_roles to service_role;
revoke execute on function private.seed_access_roles(uuid),private.seed_org_roles(),private.default_staff_role(),private.role_before_update(),private.role_after_update() from public,anon,authenticated;
revoke execute on function private.has_permission(text),private.can_any_permission(text[]) from public,anon;
grant execute on function private.has_permission(text),private.can_any_permission(text[]) to authenticated;
revoke execute on function public.my_access() from public,anon;
grant execute on function public.my_access() to authenticated;

-- Attaching or assigning an access role remains owner-only, independent of staff editing.
create function public.attach_staff_role_account(organization uuid,employee uuid,auth_user uuid,account_login text,access_role uuid,group_ids uuid[])
returns void language plpgsql security definer set search_path='' as $$
declare e public.employees; r public.access_roles;
begin
  select * into e from public.employees where id=employee and org_id=organization for update;
  if not found or not e.active or e.profile_id is not null then raise exception 'employee unavailable' using errcode='23514'; end if;
  select * into r from public.access_roles where id=access_role and org_id=organization and active;
  if not found then raise exception 'role unavailable' using errcode='42501'; end if;
  insert into public.profiles(id,org_id,role,full_name,login,can_take_payments,employee_ref,access_role_id)
  values(auth_user,organization,'teacher',e.full_name,account_login,'payments.receive'=any(r.permissions),e.id,r.id);
  perform private.replace_staff_groups(organization,auth_user,group_ids);
end
$$;
create function public.set_staff_role_access(employee uuid,enabled boolean,access_role uuid,group_ids uuid[])
returns void language plpgsql security definer set search_path='' as $$
declare e public.employees; r public.access_roles; oid uuid:=private.my_org();
begin
  if not private.is_owner() then raise exception 'not allowed' using errcode='42501'; end if;
  select * into e from public.employees where id=employee and org_id=oid for update;
  if not found or e.profile_id is null or (enabled and not e.active) then raise exception 'employee unavailable' using errcode='23514'; end if;
  if enabled then
    select * into r from public.access_roles where id=access_role and org_id=oid and active;
    if not found then raise exception 'role unavailable' using errcode='42501'; end if;
    update public.profiles set access_enabled=true,access_role_id=r.id,can_take_payments=('payments.receive'=any(r.permissions))
      where id=e.profile_id and org_id=oid and role='teacher';
    if not found then raise exception 'not allowed' using errcode='42501'; end if;
    perform private.replace_staff_groups(oid,e.profile_id,group_ids);
  else
    update public.profiles set access_enabled=false,can_take_payments=false where id=e.profile_id and org_id=oid and role='teacher';
  end if;
end
$$;
revoke execute on function public.attach_staff_role_account(uuid,uuid,uuid,text,uuid,uuid[]) from public,anon,authenticated;
grant execute on function public.attach_staff_role_account(uuid,uuid,uuid,text,uuid,uuid[]) to service_role;
revoke execute on function public.set_staff_role_access(uuid,boolean,uuid,uuid[]) from public,anon;
grant execute on function public.set_staff_role_access(uuid,boolean,uuid,uuid[]) to authenticated;

-- Older deployed code continues using the original account API during rollout.
create or replace function public.attach_staff_account(organization uuid,employee uuid,auth_user uuid,account_login text,can_pay boolean,group_ids uuid[])
returns void language plpgsql security definer set search_path='' as $$
declare rid uuid;
begin
  select id into rid from public.access_roles where org_id=organization and system_key=case when can_pay then 'teacher_payments' else 'teacher' end;
  perform public.attach_staff_role_account(organization,employee,auth_user,account_login,rid,group_ids);
end
$$;
create or replace function public.set_staff_access(employee uuid,enabled boolean,can_pay boolean,group_ids uuid[])
returns void language plpgsql security definer set search_path='' as $$
declare rid uuid;
begin
  select id into rid from public.access_roles where org_id=private.my_org() and system_key=case when can_pay then 'teacher_payments' else 'teacher' end;
  perform public.set_staff_role_access(employee,enabled,rid,group_ids);
end
$$;

-- Read permissions include data consumed by the allowed page, constrained by group scope.
drop policy profiles_select on public.profiles;
create policy profiles_select on public.profiles for select to authenticated using (
  org_id=(select private.my_org()) and (id=(select auth.uid()) or (select private.can_any_permission(array['staff.view','groups.view'])))
);
drop policy groups_select on public.groups;
create policy groups_select on public.groups for select to authenticated using (
  private.can_group(id) and (select private.can_any_permission(array['dashboard.view','attendance.view','children.view','groups.view','staff.view','reports.view']))
);
drop policy groups_insert on public.groups;
create policy groups_insert on public.groups for insert to authenticated with check (
  org_id=(select private.my_org()) and (select private.has_permission('groups.manage'))
);
drop policy groups_update on public.groups;
create policy groups_update on public.groups for update to authenticated using (
  private.can_group(id) and (select private.has_permission('groups.manage'))
) with check (org_id=(select private.my_org()) and (select private.has_permission('groups.manage')));
drop policy groups_delete on public.groups;
create policy groups_delete on public.groups for delete to authenticated using (
  private.can_group(id) and (select private.has_permission('groups.manage'))
);
drop policy staff_select on public.group_staff;
create policy staff_select on public.group_staff for select to authenticated using (
  private.can_group(group_id) and (select private.can_any_permission(array['staff.view','groups.view']))
);
drop policy staff_insert on public.group_staff;
create policy staff_insert on public.group_staff for insert to authenticated with check (
  (select private.has_permission('groups.manage')) and private.can_group(group_id)
  and exists(select 1 from public.profiles p where p.id=profile_id and p.org_id=(select private.my_org()) and p.role='teacher')
);
drop policy staff_delete on public.group_staff;
create policy staff_delete on public.group_staff for delete to authenticated using (
  private.can_group(group_id) and (select private.has_permission('groups.manage'))
);
create function public.group_child_counts() returns table(group_id uuid, child_count bigint)
language sql stable security definer set search_path='' as $$
  select c.group_id,count(*) from public.children c
  where c.status='active' and private.can_group(c.group_id) and private.has_permission('groups.view')
  group by c.group_id
$$;
revoke execute on function public.group_child_counts() from public,anon;
grant execute on function public.group_child_counts() to authenticated;
drop policy children_select on public.children;
create policy children_select on public.children for select to authenticated using (
  private.can_group(group_id) and (select private.can_any_permission(array['dashboard.view','attendance.view','children.view','reports.view']))
);
drop policy children_insert on public.children;
create policy children_insert on public.children for insert to authenticated with check (
  org_id=(select private.my_org()) and private.can_group(group_id) and (select private.has_permission('children.create'))
);
drop policy children_update on public.children;
create policy children_update on public.children for update to authenticated using (
  private.can_group(group_id) and (select private.has_permission('children.manage'))
) with check (org_id=(select private.my_org()) and private.can_group(group_id) and (select private.has_permission('children.manage')));
drop policy faces_insert on public.child_faces;
create policy faces_insert on public.child_faces for insert to authenticated with check (private.can_child(child_id) and (select private.has_permission('children.face')));
drop policy faces_delete on public.child_faces;
create policy faces_delete on public.child_faces for delete to authenticated using (private.can_child(child_id) and (select private.has_permission('children.face')));
drop policy faces_select on public.child_faces;
create policy faces_select on public.child_faces for select to authenticated using (private.can_child(child_id) and (select private.can_any_permission(array['children.view','attendance.manage'])));
drop policy attendance_select on public.attendance;
create policy attendance_select on public.attendance for select to authenticated using (private.can_child(child_id) and (select private.can_any_permission(array['attendance.view','children.view','dashboard.view','reports.view'])));
drop policy attendance_insert on public.attendance;
create policy attendance_insert on public.attendance for insert to authenticated with check (
  private.can_child(child_id) and marked_by=(select auth.uid()) and (select private.has_permission('attendance.manage'))
  and ((select private.is_owner()) or date=public.local_today())
);
drop policy attendance_delete on public.attendance;
create policy attendance_delete on public.attendance for delete to authenticated using (
  private.can_child(child_id) and (select private.has_permission('attendance.manage'))
  and ((select private.is_owner()) or date=public.local_today())
);
drop policy charges_select on public.charges;
create policy charges_select on public.charges for select to authenticated using (private.can_child(child_id) and (select private.can_any_permission(array['children.view','dashboard.view','reports.view'])));
drop policy payments_select on public.payments;
create policy payments_select on public.payments for select to authenticated using (private.can_child(child_id) and (select private.can_any_permission(array['children.view','dashboard.view','reports.view'])));
drop policy payments_delete on public.payments;
create policy payments_delete on public.payments for delete to authenticated using (private.can_child(child_id) and (select private.has_permission('payments.delete')));
drop policy photos_insert on storage.objects;
create policy photos_insert on storage.objects for insert to authenticated with check (
  bucket_id='photos' and (storage.foldername(name))[1]=(select private.my_org())::text
  and (select private.has_permission('children.face'))
  and exists(select 1 from public.children c where c.id::text=(storage.foldername(name))[2])
);
create or replace function public.set_child_photo(cid uuid,path text) returns void
language plpgsql security definer set search_path='' as $$
begin
  if not coalesce(private.has_permission('children.face') and private.can_child(cid)
    and path like private.my_org()::text || '/' || cid::text || '/%',false) then raise exception 'not allowed' using errcode='42501'; end if;
  update public.children set photo_path=path,consent_given_at=coalesce(consent_given_at,now()) where id=cid and status='active';
end
$$;

-- Expenses and staff are organization-wide data; separate view and mutation policies.
drop policy expenses_all on public.expenses;
create policy expenses_read on public.expenses for select to authenticated using (org_id=(select private.my_org()) and (select private.can_any_permission(array['expenses.view','dashboard.view','reports.view'])));
create policy expenses_insert on public.expenses for insert to authenticated with check (org_id=(select private.my_org()) and (select private.has_permission('expenses.add')));
create policy expenses_update on public.expenses for update to authenticated using (org_id=(select private.my_org()) and (select private.has_permission('expenses.add'))) with check (org_id=(select private.my_org()) and (select private.has_permission('expenses.add')));
create policy expenses_delete on public.expenses for delete to authenticated using (org_id=(select private.my_org()) and (select private.has_permission('expenses.delete')));
drop policy expense_categories_owner on public.expense_categories;
create policy categories_read on public.expense_categories for select to authenticated using (org_id=(select private.my_org()) and (select private.can_any_permission(array['expenses.view','dashboard.view','reports.view'])));
create policy categories_insert on public.expense_categories for insert to authenticated with check (org_id=(select private.my_org()) and (select private.has_permission('expenses.categories')));
create policy categories_update on public.expense_categories for update to authenticated using (org_id=(select private.my_org()) and (select private.has_permission('expenses.categories'))) with check (org_id=(select private.my_org()) and (select private.has_permission('expenses.categories')));
drop policy employees_owner on public.employees;
create policy employees_read on public.employees for select to authenticated using (org_id=(select private.my_org()) and (select private.has_permission('staff.view')));
create policy employees_insert on public.employees for insert to authenticated with check (org_id=(select private.my_org()) and (select private.has_permission('staff.manage')));
create policy employees_update on public.employees for update to authenticated using (org_id=(select private.my_org()) and (select private.has_permission('staff.manage'))) with check (org_id=(select private.my_org()) and (select private.has_permission('staff.manage')));
drop policy employee_positions_owner on public.employee_positions;
create policy positions_read on public.employee_positions for select to authenticated using (org_id=(select private.my_org()) and (select private.has_permission('staff.view')));
create policy positions_insert on public.employee_positions for insert to authenticated with check (org_id=(select private.my_org()) and (select private.has_permission('staff.manage')));
create policy positions_update on public.employee_positions for update to authenticated using (org_id=(select private.my_org()) and (select private.has_permission('staff.manage'))) with check (org_id=(select private.my_org()) and (select private.has_permission('staff.manage')));
drop policy recurring_owner on public.recurring_expenses;
create policy recurring_read on public.recurring_expenses for select to authenticated using (org_id=(select private.my_org()) and (select private.has_permission('expenses.view')));
create policy recurring_insert on public.recurring_expenses for insert to authenticated with check (org_id=(select private.my_org()) and (select private.has_permission('expenses.recurring')));
create policy recurring_update on public.recurring_expenses for update to authenticated using (org_id=(select private.my_org()) and (select private.has_permission('expenses.recurring'))) with check (org_id=(select private.my_org()) and (select private.has_permission('expenses.recurring')));
drop policy expense_dues_owner on public.expense_dues;
create policy dues_read on public.expense_dues for select to authenticated using (org_id=(select private.my_org()) and (select private.can_any_permission(array['expenses.view','dashboard.view','reports.view'])));


create or replace function public.ensure_expense_dues() returns void
language plpgsql security definer set search_path = '' as $$
declare e public.employees; r public.recurring_expenses;
begin
  if not private.can_any_permission(array['expenses.view','dashboard.view','reports.view']) then raise exception 'not allowed' using errcode = '42501'; end if;
  for e in select * from public.employees where org_id = private.my_org() and active order by id for share loop
    perform private.fill_employee_due(e);
  end loop;
  for r in select * from public.recurring_expenses where org_id = private.my_org() and active order by id for share loop
    perform private.fill_recurring_due(r);
  end loop;
end
$$;

create or replace function public.pay_expense_dues(due_ids uuid[], payment_amount bigint, payment_date date, payment_note text, payment_request uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare d public.expense_dues; remaining bigint; amount_to_pay bigint; matched int := 0; oid uuid := private.my_org();
begin
  if not private.has_permission('expenses.settle') then raise exception 'not allowed' using errcode = '42501'; end if;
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

create or replace function public.adjust_expense_due(due uuid, new_amount bigint) returns void
language plpgsql security definer set search_path = '' as $$
declare d public.expense_dues; paid bigint;
begin
  if not private.has_permission('expenses.settle') then raise exception 'not allowed' using errcode = '42501'; end if;
  select * into d from public.expense_dues where id = due and org_id = private.my_org() for update;
  if not found then raise exception 'not allowed' using errcode = '42501'; end if;
  select coalesce(sum(amount),0) into paid from public.expenses where due_id = d.id;
  if new_amount is null or new_amount < greatest(paid,1) or new_amount > 999999999999 then
    raise exception 'amount below paid' using errcode = '22023';
  end if;
  update public.expense_dues set expected = new_amount where id = d.id;
end
$$;

create or replace function public.add_manual_expense(selected_category uuid, expense_amount bigint, expense_date date, expense_note text, expense_request uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare oid uuid := private.my_org(); c public.expense_categories;
begin
  if not private.has_permission('expenses.add') then raise exception 'not allowed' using errcode = '42501'; end if;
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


create function public.set_opening_debt(child uuid,amount bigint) returns void
language plpgsql security definer set search_path='' as $$
begin
  if not (private.has_permission('children.manage') and private.can_child(child)) then
    raise exception 'not allowed' using errcode='42501';
  end if;
  if amount is null or amount<0 or amount>999999999999 then raise exception 'invalid amount' using errcode='22023'; end if;
  if amount>0 then
    insert into public.charges(child_id,period,amount) values(child,'1970-01-01',amount)
    on conflict(child_id,period) do update set amount=excluded.amount;
  else delete from public.charges where child_id=child and period='1970-01-01'; end if;
end
$$;
revoke execute on function public.set_opening_debt(uuid,bigint) from public,anon;
grant execute on function public.set_opening_debt(uuid,bigint) to authenticated;

commit;
