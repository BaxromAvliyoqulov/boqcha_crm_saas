-- Per-organization positions and one employee record for payroll and account access.
begin;
create table public.employee_positions (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  name text not null check (length(trim(name)) between 1 and 80),
  active boolean not null default true,
  unique(id, org_id)
);
create unique index employee_position_name on public.employee_positions(org_id, lower(trim(name)));

create function private.seed_employee_positions(oid uuid) returns void
language sql security definer set search_path = '' as $$
  insert into public.employee_positions(org_id, name)
  select oid, name from unnest(array[
    'Tarbiyachi', 'Tarbiyachi yordamchisi', 'Mudira', 'Administrator',
    'Metodist', 'Oshpaz', 'Oshpaz yordamchisi', 'Hamshira', 'Farrosh',
    'Qorovul', 'Bog''cha psixologi', 'Hisobchi', 'Logoped', 'Haydovchi', 'Boshqa'
  ]) name on conflict do nothing
$$;
create function private.seed_org_positions() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform private.seed_employee_positions(new.id);
  return new;
end
$$;
create trigger seed_org_positions after insert on public.organizations
for each row execute function private.seed_org_positions();
select private.seed_employee_positions(id) from public.organizations;
insert into public.employee_positions(org_id,name)
select distinct on (org_id, lower(trim(position))) org_id, trim(position)
from public.employees order by org_id,lower(trim(position)),trim(position)
on conflict do nothing;

alter table public.employees add column position_id uuid;
alter table public.employees add foreign key(position_id,org_id)
references public.employee_positions(id,org_id);
update public.employees e set position_id=p.id
from public.employee_positions p where p.org_id=e.org_id and lower(trim(p.name))=lower(trim(e.position));
alter table public.employees alter column position_id set not null;
create index on public.employees(org_id,position_id);

-- New writes select a catalog ID. Legacy writes still accept a position label.
create function private.resolve_employee_position() returns trigger
language plpgsql security definer set search_path = '' as $$
declare p public.employee_positions;
begin
  if new.position_id is null or (tg_op='UPDATE' and new.position_id is not distinct from old.position_id and new.position is distinct from old.position) then
    insert into public.employee_positions(org_id,name) values(new.org_id,trim(new.position)) on conflict do nothing;
    select * into p from public.employee_positions where org_id=new.org_id and lower(trim(name))=lower(trim(new.position));
  else
    select * into p from public.employee_positions where id=new.position_id and org_id=new.org_id;
  end if;
  if not found or (not p.active and (tg_op='INSERT' or p.id is distinct from old.position_id)) then
    raise exception 'position unavailable' using errcode='23514';
  end if;
  new.position_id := p.id;
  new.position := p.name;
  return new;
end
$$;
create trigger resolve_employee_position before insert or update of position,position_id on public.employees
for each row execute function private.resolve_employee_position();
create function private.sync_position_name() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.name is distinct from old.name then
    update public.employees set position=new.name where position_id=new.id and org_id=new.org_id;
  end if;
  return new;
end
$$;
create trigger sync_position_name after update of name on public.employee_positions
for each row execute function private.sync_position_name();

alter table public.employee_positions enable row level security;
create policy employee_positions_owner on public.employee_positions for all to authenticated
using ((select private.is_owner()) and org_id=(select private.my_org()))
with check ((select private.is_owner()) and org_id=(select private.my_org()));
revoke all on public.employee_positions from anon,authenticated;
grant select on public.employee_positions to authenticated;
grant insert(org_id,name) on public.employee_positions to authenticated;
grant update(name,active) on public.employee_positions to authenticated;
grant all on public.employee_positions to service_role;
grant insert(position_id),update(position_id) on public.employees to authenticated;

alter table public.profiles add column access_enabled boolean not null default true,
  add column employee_ref uuid unique,
  add foreign key(employee_ref,org_id) references public.employees(id,org_id);
update public.profiles p set employee_ref=e.id, access_enabled=e.active
from public.employees e where e.profile_id=p.id and p.role='teacher';

-- The login is attached to a pre-existing employee instead of adding a duplicate.
create or replace function private.sync_employee_profile() returns trigger
language plpgsql security definer set search_path = '' as $$
declare eid uuid;
begin
  if tg_op='DELETE' then
    -- Removing credentials never terminates employment or changes payroll.
    update public.employees set profile_id=null where profile_id=old.id;
    return old;
  end if;
  if new.role='teacher' then
    if tg_op='INSERT' then
      if new.employee_ref is not null then
        update public.employees set profile_id=new.id where id=new.employee_ref and org_id=new.org_id
          and active and profile_id is null returning id into eid;
        if not found then raise exception 'employee unavailable' using errcode='23514'; end if;
      else
        insert into public.employees(org_id,profile_id,full_name,position)
        values(new.org_id,new.id,new.full_name,'Tarbiyachi') returning id into eid;
        update public.profiles set employee_ref=eid where id=new.id;
      end if;
    elsif new.full_name is distinct from old.full_name then
      update public.employees set full_name=new.full_name where profile_id=new.id and full_name is distinct from new.full_name;
    end if;
  end if;
  return new;
end
$$;

create function private.sync_employee_access() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.profile_id is not null then
    if new.full_name is distinct from old.full_name then
      update public.profiles set full_name=new.full_name where id=new.profile_id and org_id=new.org_id
        and full_name is distinct from new.full_name;
    end if;
    if old.active and not new.active then
      update public.profiles set access_enabled=false,can_take_payments=false
      where id=new.profile_id and org_id=new.org_id and role='teacher';
    end if;
  end if;
  return null;
end
$$;
create trigger sync_employee_access after update of full_name,active on public.employees
for each row execute function private.sync_employee_access();

-- Revoked accounts must lose access even if they still hold a valid auth token.
create or replace function private.my_org() returns uuid
language sql stable security definer set search_path = ''
as $$ select org_id from public.profiles where id=auth.uid() and access_enabled $$;
create or replace function private.is_owner() returns boolean
language sql stable security definer set search_path = ''
as $$ select exists(select 1 from public.profiles where id=auth.uid() and role='owner' and access_enabled) $$;
create or replace function private.can_group(gid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.groups g join public.profiles p on p.org_id=g.org_id
    where g.id=gid and p.id=auth.uid() and p.access_enabled
      and (p.role='owner' or exists(select 1 from public.group_staff s where s.group_id=g.id and s.profile_id=p.id))
  )
$$;
create or replace function private.can_pay() returns boolean
language sql stable security definer set search_path = ''
as $$ select exists(select 1 from public.profiles where id=auth.uid() and access_enabled and (role='owner' or can_take_payments)) $$;

create function private.replace_staff_groups(oid uuid,pid uuid,gids uuid[]) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if gids is null or array_position(gids,null) is not null or cardinality(gids)>1000
    or exists(select 1 from unnest(gids) gid where not exists(select 1 from public.groups g where g.id=gid and g.org_id=oid)) then
    raise exception 'invalid groups' using errcode='42501';
  end if;
  insert into public.group_staff(group_id,profile_id)
  select distinct gid,pid from unnest(gids) gid on conflict do nothing;
  delete from public.group_staff where profile_id=pid and not(group_id=any(gids));
end
$$;

create function public.attach_staff_account(organization uuid,employee uuid,auth_user uuid,account_login text,can_pay boolean,group_ids uuid[])
returns void language plpgsql security definer set search_path = '' as $$
declare e public.employees;
begin
  select * into e from public.employees where id=employee and org_id=organization for update;
  if not found or not e.active or e.profile_id is not null then
    raise exception 'employee unavailable' using errcode='23514';
  end if;
  insert into public.profiles(id,org_id,role,full_name,login,can_take_payments,employee_ref)
  values(auth_user,organization,'teacher',e.full_name,account_login,can_pay,e.id);
  perform private.replace_staff_groups(organization,auth_user,group_ids);
end
$$;

create function public.set_staff_access(employee uuid,enabled boolean,can_pay boolean,group_ids uuid[])
returns void language plpgsql security definer set search_path = '' as $$
declare e public.employees; oid uuid:=private.my_org();
begin
  if not private.is_owner() then raise exception 'not allowed' using errcode='42501'; end if;
  select * into e from public.employees where id=employee and org_id=oid for update;
  if not found or e.profile_id is null or (enabled and not e.active) then
    raise exception 'employee unavailable' using errcode='23514';
  end if;
  update public.profiles set access_enabled=enabled,can_take_payments=enabled and can_pay
    where id=e.profile_id and org_id=oid and role='teacher';
  if not found then raise exception 'not allowed' using errcode='42501'; end if;
  -- Disabling access retains group assignments for a later reactivation.
  if enabled then perform private.replace_staff_groups(oid,e.profile_id,group_ids); end if;
end
$$;

revoke execute on function private.seed_employee_positions(uuid),private.seed_org_positions(),private.resolve_employee_position(),private.sync_position_name(),private.sync_employee_access(),private.replace_staff_groups(uuid,uuid,uuid[]) from public,anon,authenticated;
revoke execute on function public.attach_staff_account(uuid,uuid,uuid,text,boolean,uuid[]) from public,anon,authenticated;
grant execute on function public.attach_staff_account(uuid,uuid,uuid,text,boolean,uuid[]) to service_role;
revoke execute on function public.set_staff_access(uuid,boolean,boolean,uuid[]) from public,anon;
grant execute on function public.set_staff_access(uuid,boolean,boolean,uuid[]) to authenticated;
commit;
