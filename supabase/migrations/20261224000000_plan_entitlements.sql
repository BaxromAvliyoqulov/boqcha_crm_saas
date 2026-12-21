-- Plan entitlements layer over tenant roles. Null quotas mean unlimited.
begin;
create function private.all_plan_features() returns text[]
language sql immutable set search_path='' as $$
  select array['dashboard.view','attendance.view','children.view','groups.view','staff.view','expenses.view','reports.view','attendance.manage','children.create','children.manage','children.face','payments.receive','payments.delete','groups.manage','staff.manage','expenses.add','expenses.delete','expenses.categories','expenses.recurring','expenses.settle','reports.export','attendance.face','roles.manage','staff.accounts']::text[]
$$;
create function private.valid_plan_features(features text[]) returns boolean
language sql immutable set search_path='' as $$
  select array_position(features,null) is null and features <@ private.all_plan_features()
    and (not (features && array['attendance.manage','attendance.face']) or 'attendance.view'=any(features))
    and (not ('attendance.face'=any(features)) or 'attendance.manage'=any(features))
    and (not (features && array['children.create','children.manage','children.face','payments.receive','payments.delete']) or 'children.view'=any(features))
    and (not ('groups.manage'=any(features)) or 'groups.view'=any(features))
    and (not (features && array['staff.manage','roles.manage','staff.accounts']) or 'staff.view'=any(features))
    and (not (features && array['expenses.add','expenses.delete','expenses.categories','expenses.recurring','expenses.settle']) or 'expenses.view'=any(features))
    and (not ('reports.export'=any(features)) or 'reports.view'=any(features))
$$;
alter table public.saas_plans
  add column max_children integer check(max_children between 0 and 1000000),
  add column max_employees integer check(max_employees between 0 and 1000000),
  add column max_groups integer check(max_groups between 0 and 1000000),
  add column features text[] not null default private.all_plan_features() check(private.valid_plan_features(features));
grant execute on function private.all_plan_features(),private.valid_plan_features(text[]) to authenticated,service_role;
grant insert(max_children,max_employees,max_groups,features),update(max_children,max_employees,max_groups,features) on public.saas_plans to authenticated;

create function private.plan_features(oid uuid) returns text[]
language sql stable security definer set search_path='' as $$
  select coalesce((select p.features from public.saas_subscriptions s join public.saas_plans p on p.id=s.plan_id where s.org_id=oid),private.all_plan_features())
$$;
create function private.plan_has_feature(oid uuid,feature text) returns boolean
language sql stable security definer set search_path='' as $$
  select oid is not null and feature=any(private.plan_features(oid))
$$;
create function private.my_plan_has_feature(feature text) returns boolean
language sql stable security definer set search_path='' as $$
  select private.plan_has_feature(private.my_org(),feature)
$$;

create or replace function private.has_permission(permission text) returns boolean
language sql stable security definer set search_path='' as $$
  select exists(
    select 1 from public.profiles p left join public.access_roles r on r.id=p.access_role_id and r.org_id=p.org_id
    where p.id=auth.uid() and p.org_id=private.my_org()
    and private.plan_has_feature(p.org_id,permission)
    and (p.role='owner' or (r.active and permission=any(r.permissions)))
  )
$$;
create or replace function public.my_access() returns jsonb
language sql stable security definer set search_path='' as $$
  select jsonb_build_object(
    'role_name',case when p.role='owner' then 'Egasi' else coalesce(r.name,'Rol belgilanmagan') end,
    'permissions',to_jsonb(array(select v from unnest(case when p.role='owner' then private.all_plan_features() else coalesce(r.permissions,'{}'::text[]) end) v
      where v not in ('attendance.face','roles.manage','staff.accounts') and v=any(private.plan_features(p.org_id)))),
    'plan_features',to_jsonb(private.plan_features(p.org_id)),
    'group_scope',case when p.role='owner' then 'all' else coalesce(r.group_scope,'assigned') end)
  from public.profiles p left join public.access_roles r on r.id=p.access_role_id and r.org_id=p.org_id and r.active
  where p.id=auth.uid() and p.org_id=private.my_org()
$$;

-- Owner-only tools still require the subscription feature.
drop policy access_roles_create on public.access_roles;
create policy access_roles_create on public.access_roles for insert to authenticated with check
  (org_id=(select private.my_org()) and (select private.is_owner()) and (select private.my_plan_has_feature('roles.manage')));
drop policy access_roles_edit on public.access_roles;
create policy access_roles_edit on public.access_roles for update to authenticated
  using(org_id=(select private.my_org()) and (select private.is_owner()) and (select private.my_plan_has_feature('roles.manage')))
  with check(org_id=(select private.my_org()) and (select private.is_owner()) and (select private.my_plan_has_feature('roles.manage')));

drop policy attendance_insert on public.attendance;
create policy attendance_insert on public.attendance for insert to authenticated with check (
  private.can_child(child_id) and (select private.has_permission('attendance.manage'))
  and (method='manual' or (select private.my_plan_has_feature('attendance.face')))
  and (select auth.uid()) = marked_by
  and ((select private.is_owner()) or date=public.local_today())
);
drop policy faces_select on public.child_faces;
create policy faces_select on public.child_faces for select to authenticated using (
  private.can_child(child_id) and (
    ((select private.has_permission('children.view')) and (select private.my_plan_has_feature('children.face')))
    or ((select private.has_permission('attendance.manage')) and (select private.my_plan_has_feature('attendance.face')))
  )
);

-- Serialize quota increases per organization, including parallel inserts and reactivation.
create function private.enforce_plan_quota() returns trigger
language plpgsql security definer set search_path='' as $$
declare plan_ref uuid; quota integer; used bigint;
begin
  if tg_table_name='children' then
    if new.status<>'active' then return new; end if;
    if tg_op='UPDATE' and old.status='active' and old.org_id=new.org_id then return new; end if;
  elsif tg_table_name='employees' then
    if not new.active then return new; end if;
    if tg_op='UPDATE' and old.active and old.org_id=new.org_id then return new; end if;
  elsif tg_op='UPDATE' and old.org_id=new.org_id then return new;
  end if;

  -- Reject cross-tenant writes without disclosing another subscription's capacity.
  if auth.uid() is not null and private.my_org() is distinct from new.org_id then
    return new; -- Existing RLS validates the row's organization.
  end if;
  select plan_id into plan_ref from public.saas_subscriptions where org_id=new.org_id for update;
  if plan_ref is null then return new; end if;
  select case tg_table_name when 'children' then max_children when 'employees' then max_employees else max_groups end
    into quota from public.saas_plans where id=plan_ref for share;
  if quota is null then return new; end if;
  if tg_table_name='children' then
    select count(*) into used from public.children where org_id=new.org_id and status='active';
  elsif tg_table_name='employees' then
    select count(*) into used from public.employees where org_id=new.org_id and active;
  else
    select count(*) into used from public.groups where org_id=new.org_id;
  end if;
  if used>=quota then raise exception 'plan_limit_%',tg_table_name using errcode='P0001'; end if;
  return new;
end
$$;
create trigger plan_children_quota before insert or update of status,org_id on public.children
for each row execute function private.enforce_plan_quota();
create trigger plan_employees_quota before insert or update of active,org_id on public.employees
for each row execute function private.enforce_plan_quota();
create trigger plan_groups_quota before insert or update of org_id on public.groups
for each row execute function private.enforce_plan_quota();

create function private.plan_usage(oid uuid) returns jsonb
language sql stable security definer set search_path='' as $$
  select jsonb_build_object(
    'name',coalesce(p.name,'Muddatsiz'), 'features',private.plan_features(s.org_id),
    'starts_on',s.starts_on,'ends_on',s.ends_on,
    'children',jsonb_build_object('used',(select count(*) from public.children where org_id=oid and status='active'),'limit',p.max_children),
    'employees',jsonb_build_object('used',(select count(*) from public.employees where org_id=oid and active),'limit',p.max_employees),
    'groups',jsonb_build_object('used',(select count(*) from public.groups where org_id=oid),'limit',p.max_groups))
  from public.saas_subscriptions s left join public.saas_plans p on p.id=s.plan_id where s.org_id=oid
$$;
create function public.my_plan_usage() returns jsonb
language sql stable security definer set search_path='' as $$
  select private.plan_usage(private.my_org()) where private.is_owner()
$$;
create function public.saas_org_usage(organization uuid) returns jsonb
language sql stable security definer set search_path='' as $$
  select private.plan_usage(organization) where private.is_saas_admin()
$$;
revoke execute on function private.plan_features(uuid),private.plan_has_feature(uuid,text),private.enforce_plan_quota(),private.plan_usage(uuid) from public,anon,authenticated;
revoke execute on function private.my_plan_has_feature(text) from public,anon;
grant execute on function private.my_plan_has_feature(text) to authenticated;
revoke execute on function public.my_plan_usage(),public.saas_org_usage(uuid) from public,anon;
grant execute on function public.my_plan_usage(),public.saas_org_usage(uuid) to authenticated;

create or replace function public.attach_staff_role_account(organization uuid,employee uuid,auth_user uuid,account_login text,access_role uuid,group_ids uuid[])
returns void language plpgsql security definer set search_path='' as $$
declare e public.employees; r public.access_roles;
begin
  if not private.plan_has_feature(organization,'staff.accounts') then raise exception 'not allowed' using errcode='42501'; end if;
  select * into e from public.employees where id=employee and org_id=organization for update;
  if not found or not e.active or e.profile_id is not null then raise exception 'employee unavailable' using errcode='23514'; end if;
  select * into r from public.access_roles where id=access_role and org_id=organization and active;
  if not found then raise exception 'role unavailable' using errcode='42501'; end if;
  insert into public.profiles(id,org_id,role,full_name,login,can_take_payments,employee_ref,access_role_id)
  values(auth_user,organization,'teacher',e.full_name,account_login,'payments.receive'=any(r.permissions),e.id,r.id);
  perform private.replace_staff_groups(organization,auth_user,group_ids);
end
$$;
create or replace function public.set_staff_role_access(employee uuid,enabled boolean,access_role uuid,group_ids uuid[])
returns void language plpgsql security definer set search_path='' as $$
declare e public.employees; r public.access_roles; oid uuid:=private.my_org();
begin
  if not private.is_owner() or not private.my_plan_has_feature('staff.accounts') then raise exception 'not allowed' using errcode='42501'; end if;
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

create function public.child_face_counts(child uuid default null) returns table(child_id uuid,face_count bigint)
language sql stable security definer set search_path='' as $$
  select f.child_id,count(*) from public.child_faces f
  where (child is null or f.child_id=child) and private.can_child(f.child_id) and private.has_permission('children.view')
  group by f.child_id
$$;
revoke execute on function public.child_face_counts(uuid) from public,anon;
grant execute on function public.child_face_counts(uuid) to authenticated;

-- A plan can disable staff accounts while the organization owner retains access.
create or replace function private.my_org() returns uuid
language sql stable security definer set search_path='' as $$
  select org_id from public.profiles where id=auth.uid() and access_enabled
    and private.org_subscription_active(org_id)
    and (role='owner' or private.plan_has_feature(org_id,'staff.accounts'))
$$;
create or replace function public.saas_account_status() returns text
language sql stable security definer set search_path='' as $$
  select case
    when private.is_saas_admin() then 'platform'
    when p.id is null or not p.access_enabled then 'denied'
    when s.org_id is null or s.suspended then 'suspended'
    when s.starts_on>public.local_today() then 'pending'
    when s.ends_on<public.local_today() then 'expired'
    when p.role='teacher' and not private.plan_has_feature(p.org_id,'staff.accounts') then 'denied'
    else 'tenant'
  end
  from (select auth.uid() as uid) u
  left join public.profiles p on p.id=u.uid
  left join public.saas_subscriptions s on s.org_id=p.org_id
$$;
drop policy children_delete on public.children;
create policy children_delete on public.children for delete to authenticated using(
  (select private.is_owner()) and org_id=(select private.my_org()) and (select private.has_permission('children.manage'))
);
drop policy photos_delete on storage.objects;
create policy photos_delete on storage.objects for delete to authenticated using(
  bucket_id='photos' and (storage.foldername(name))[1]=(select private.my_org())::text
  and (select private.is_owner()) and (select private.has_permission('children.face'))
);
drop policy audit_select on public.audit_log;
create policy audit_select on public.audit_log for select to authenticated using(
  (select private.is_owner()) and org_id=(select private.my_org()) and (select private.has_permission('reports.view'))
);

create function public.my_resource_quota(resource text) returns jsonb
language sql stable security definer set search_path='' as $$
  select private.plan_usage(private.my_org())->resource where
    case resource when 'children' then private.has_permission('children.create') or private.has_permission('children.manage')
      when 'employees' then private.has_permission('staff.manage')
      when 'groups' then private.has_permission('groups.manage')
      else false end
$$;
revoke execute on function public.my_resource_quota(text) from public,anon;
grant execute on function public.my_resource_quota(text) to authenticated;

commit;
