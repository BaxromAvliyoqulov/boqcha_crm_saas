-- Platform administration is separate from tenant ownership.
begin;
create table public.saas_admins (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null check (length(trim(full_name)) between 1 and 100),
  login text not null unique,
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create table public.saas_plans (
  id uuid primary key default gen_random_uuid(),
  name text not null check(length(trim(name)) between 1 and 80),
  price bigint not null check(price between 0 and 999999999999),
  duration_days int not null check(duration_days between 1 and 3660),
  description text not null default '' check(length(description)<=500),
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create unique index saas_plan_name on public.saas_plans(lower(trim(name)));
insert into public.saas_plans(name,price,duration_days,description) values ('Sinov',0,14,'Boshlang''ich 14 kunlik sinov tarifi');
alter table public.organizations add column contact_phone text not null default '' check(length(contact_phone)<=40);

create table public.saas_subscriptions (
  org_id uuid primary key references public.organizations(id) on delete cascade,
  plan_id uuid references public.saas_plans(id),
  status text not null check(status in ('trial','active')),
  starts_on date not null,
  ends_on date,
  price bigint not null default 0 check(price between 0 and 999999999999),
  suspended boolean not null default false,
  updated_at timestamptz not null default now(),
  check(ends_on is null or ends_on>=starts_on),
  check(plan_id is null or ends_on is not null)
);
create table public.saas_subscription_events (
  id bigint generated always as identity primary key,
  org_id uuid not null references public.organizations(id) on delete cascade,
  actor_id uuid references auth.users(id) on delete set null,
  previous jsonb,
  current jsonb not null,
  created_at timestamptz not null default now()
);
create index saas_subscription_events_org on public.saas_subscription_events(org_id,created_at desc);
create table public.saas_renewal_requests (
  org_id uuid not null references public.organizations(id) on delete cascade,
  request_id uuid not null,
  primary key(org_id,request_id)
);
alter table public.saas_renewal_requests enable row level security;
revoke all on public.saas_renewal_requests from anon,authenticated;

-- Existing customers retain access until an administrator assigns a paid or trial period.
insert into public.saas_subscriptions(org_id,status,starts_on)
select id,'active',least(created_at::date,public.local_today()) from public.organizations;

create function private.saas_seed_subscription() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  -- Legacy provisioning is kept compatible; new platform provisioning assigns a plan atomically.
  insert into public.saas_subscriptions(org_id,status,starts_on) values(new.id,'active',public.local_today());
  return new;
end
$$;
create trigger saas_seed_subscription after insert on public.organizations
for each row execute function private.saas_seed_subscription();

create function private.saas_subscription_event() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if tg_op='INSERT' then
    insert into public.saas_subscription_events(org_id,actor_id,current) values(new.org_id,auth.uid(),to_jsonb(new));
  elsif to_jsonb(old)-'updated_at' is distinct from to_jsonb(new)-'updated_at' then
    insert into public.saas_subscription_events(org_id,actor_id,previous,current)
    values(new.org_id,auth.uid(),to_jsonb(old),to_jsonb(new));
  end if;
  return new;
end
$$;
create trigger saas_subscription_event after insert or update on public.saas_subscriptions
for each row execute function private.saas_subscription_event();

create function private.is_saas_admin() returns boolean
language sql stable security definer set search_path='' as $$
  select exists(select 1 from public.saas_admins where id=auth.uid() and active)
$$;
create function private.org_subscription_active(oid uuid) returns boolean
language sql stable security definer set search_path='' as $$
  select exists(select 1 from public.saas_subscriptions s where s.org_id=oid and not s.suspended
    and s.starts_on<=public.local_today() and (s.ends_on is null or s.ends_on>=public.local_today()))
$$;

-- All existing tenant checks go through these helpers, including direct API requests.
create or replace function private.my_org() returns uuid
language sql stable security definer set search_path='' as $$
  select org_id from public.profiles where id=auth.uid() and access_enabled and private.org_subscription_active(org_id)
$$;
create or replace function private.is_owner() returns boolean
language sql stable security definer set search_path='' as $$
  select exists(select 1 from public.profiles where id=auth.uid() and role='owner' and org_id=private.my_org())
$$;
create or replace function private.has_permission(permission text) returns boolean
language sql stable security definer set search_path='' as $$
  select exists(
    select 1 from public.profiles p left join public.access_roles r on r.id=p.access_role_id and r.org_id=p.org_id
    where p.id=auth.uid() and p.org_id=private.my_org() and (p.role='owner' or (r.active and permission=any(r.permissions)))
  )
$$;
create or replace function private.can_group(gid uuid) returns boolean
language sql stable security definer set search_path='' as $$
  select exists(
    select 1 from public.groups g join public.profiles p on p.org_id=g.org_id
    left join public.access_roles r on r.id=p.access_role_id and r.org_id=p.org_id
    where g.id=gid and p.id=auth.uid() and p.org_id=private.my_org() and (p.role='owner' or
      (r.active and (r.group_scope='all' or exists(select 1 from public.group_staff s where s.group_id=g.id and s.profile_id=p.id))))
  )
$$;

create function public.saas_account_status() returns text
language sql stable security definer set search_path='' as $$
  select case
    when private.is_saas_admin() then 'platform'
    when p.id is null or not p.access_enabled then 'denied'
    when s.org_id is null or s.suspended then 'suspended'
    when s.starts_on>public.local_today() then 'pending'
    when s.ends_on<public.local_today() then 'expired'
    else 'tenant'
  end
  from (select auth.uid() as uid) u
  left join public.profiles p on p.id=u.uid
  left join public.saas_subscriptions s on s.org_id=p.org_id
$$;
create or replace function public.my_access() returns jsonb
language sql stable security definer set search_path='' as $$
  select jsonb_build_object('role_name',case when p.role='owner' then 'Egasi' else coalesce(r.name,'Rol belgilanmagan') end,
    'permissions',case when p.role='owner' then to_jsonb(array['dashboard.view','attendance.view','children.view','groups.view','staff.view','expenses.view','reports.view','attendance.manage','children.create','children.manage','children.face','payments.receive','payments.delete','groups.manage','staff.manage','expenses.add','expenses.delete','expenses.categories','expenses.recurring','expenses.settle','reports.export']::text[]) else coalesce(to_jsonb(r.permissions),'[]'::jsonb) end,
    'group_scope',case when p.role='owner' then 'all' else coalesce(r.group_scope,'assigned') end)
  from public.profiles p left join public.access_roles r on r.id=p.access_role_id and r.org_id=p.org_id and r.active
  where p.id=auth.uid() and p.org_id=private.my_org()
$$;

alter table public.saas_admins enable row level security;
alter table public.saas_plans enable row level security;
alter table public.saas_subscriptions enable row level security;
alter table public.saas_subscription_events enable row level security;

create policy own_saas_admin on public.saas_admins for select to authenticated using(id=auth.uid() and active);
create policy platform_plans_read on public.saas_plans for select to authenticated using((select private.is_saas_admin()));
create policy platform_plans_insert on public.saas_plans for insert to authenticated with check((select private.is_saas_admin()));
create policy platform_plans_update on public.saas_plans for update to authenticated using((select private.is_saas_admin())) with check((select private.is_saas_admin()));
create policy platform_subscriptions_read on public.saas_subscriptions for select to authenticated using((select private.is_saas_admin()));
create policy platform_subscription_events_read on public.saas_subscription_events for select to authenticated using((select private.is_saas_admin()));
create policy platform_org_read on public.organizations for select to authenticated using((select private.is_saas_admin()));
create policy platform_org_edit on public.organizations for update to authenticated using((select private.is_saas_admin())) with check((select private.is_saas_admin()));
create policy platform_owner_read on public.profiles for select to authenticated using(role='owner' and (select private.is_saas_admin()));

revoke all on public.saas_admins,public.saas_plans,public.saas_subscriptions,public.saas_subscription_events from anon,authenticated;
grant select on public.saas_admins,public.saas_plans,public.saas_subscriptions,public.saas_subscription_events to authenticated;
grant insert(name,price,duration_days,description),update(name,price,duration_days,description,active) on public.saas_plans to authenticated;
grant update(name,contact_phone) on public.organizations to authenticated;
grant all on public.saas_admins,public.saas_plans,public.saas_subscriptions,public.saas_subscription_events to service_role;

-- Subscription changes are transactional and preserve a price snapshot.
create function public.saas_set_subscription(organization uuid,selected_plan uuid,state text,start_date date,end_date date)
returns void language plpgsql security definer set search_path='' as $$
declare p public.saas_plans;
begin
  if not private.is_saas_admin() then raise exception 'not allowed' using errcode='42501'; end if;
  if state not in ('trial','active') or start_date is null or end_date is null or end_date<start_date then
    raise exception 'invalid subscription' using errcode='22023';
  end if;
  select * into p from public.saas_plans where id=selected_plan and active for share;
  if not found then raise exception 'plan unavailable' using errcode='23514'; end if;
  update public.saas_subscriptions set plan_id=p.id,status=state,starts_on=start_date,ends_on=end_date,price=p.price,updated_at=now()
    where org_id=organization;
  if not found then raise exception 'organization unavailable' using errcode='23514'; end if;
end
$$;
create function public.saas_renew_subscription(organization uuid,request_id uuid) returns void
language plpgsql security definer set search_path='' as $$
declare s public.saas_subscriptions; p public.saas_plans; local_day date:=public.local_today();
begin
  if not private.is_saas_admin() then raise exception 'not allowed' using errcode='42501'; end if;
  select * into s from public.saas_subscriptions where org_id=organization for update;
  if not found or s.plan_id is null or request_id is null then raise exception 'plan unavailable' using errcode='23514'; end if;
  insert into public.saas_renewal_requests(org_id,request_id) values(organization,request_id) on conflict do nothing;
  if not found then return; end if;
  select * into p from public.saas_plans where id=s.plan_id and active for share;
  if not found then raise exception 'plan unavailable' using errcode='23514'; end if;
  -- A current subscription keeps its remaining days; an expired one starts today.
  update public.saas_subscriptions set starts_on=case when s.ends_on>=local_day then s.starts_on else local_day end,
    ends_on=greatest(s.ends_on,local_day-1)+p.duration_days,status='active',price=p.price,updated_at=now() where org_id=organization;
end
$$;
create function public.saas_suspend_subscription(organization uuid,paused boolean) returns void
language plpgsql security definer set search_path='' as $$
begin
  if not private.is_saas_admin() then raise exception 'not allowed' using errcode='42501'; end if;
  update public.saas_subscriptions set suspended=paused,updated_at=now() where org_id=organization;
  if not found then raise exception 'organization unavailable' using errcode='23514'; end if;
end
$$;

-- The authentication user is created by the authorized server, and all relational data is committed together.
create function public.saas_add_owner(organization uuid,owner_user uuid,owner_name text,owner_login text)
returns void language plpgsql security definer set search_path='' as $$
begin
  if not private.is_saas_admin() then raise exception 'not allowed' using errcode='42501'; end if;
  if length(trim(owner_name)) not between 1 and 100 or owner_login !~ '^[a-z0-9._-]{3,32}$'
    or not exists(select 1 from auth.users where id=owner_user and email=owner_login||'@users.boqcha.app')
    or exists(select 1 from public.saas_admins where id=owner_user)
  then raise exception 'invalid owner' using errcode='22023'; end if;
  perform 1 from public.organizations where id=organization for update;
  if not found then raise exception 'organization unavailable' using errcode='23514'; end if;
  if exists(select 1 from public.profiles where id=owner_user and org_id=organization and role='owner' and login=owner_login) then return; end if;
  if exists(select 1 from public.profiles where org_id=organization and role='owner') then
    raise exception 'owner already exists' using errcode='23505';
  end if;
  insert into public.profiles(id,org_id,role,full_name,login) values(owner_user,organization,'owner',trim(owner_name),owner_login);
end
$$;
create function public.saas_create_organization(org_name text,phone text,owner_user uuid,owner_name text,owner_login text,selected_plan uuid,state text,start_date date)
returns uuid language plpgsql security definer set search_path='' as $$
declare oid uuid; p public.saas_plans;
begin
  if not private.is_saas_admin() then raise exception 'not allowed' using errcode='42501'; end if;
  if length(trim(org_name)) not between 1 and 120 or length(phone)>40 or start_date is null then
    raise exception 'invalid organization' using errcode='22023';
  end if;
  select org_id into oid from public.profiles where id=owner_user and role='owner' and login=owner_login;
  if found then return oid; end if;
  select * into p from public.saas_plans where id=selected_plan and active for share;
  if not found then raise exception 'plan unavailable' using errcode='23514'; end if;
  insert into public.organizations(name,contact_phone) values(trim(org_name),phone) returning id into oid;
  perform public.saas_add_owner(oid,owner_user,owner_name,owner_login);
  perform public.saas_set_subscription(oid,p.id,state,start_date,start_date+p.duration_days-1);
  return oid;
end
$$;

revoke execute on function private.is_saas_admin(),private.org_subscription_active(uuid),private.saas_seed_subscription(),private.saas_subscription_event() from public,anon,authenticated;
grant execute on function private.is_saas_admin() to authenticated;
revoke execute on function public.saas_account_status(),public.saas_set_subscription(uuid,uuid,text,date,date),public.saas_renew_subscription(uuid,uuid),public.saas_suspend_subscription(uuid,boolean),public.saas_add_owner(uuid,uuid,text,text),public.saas_create_organization(text,text,uuid,text,text,uuid,text,date) from public,anon;
grant execute on function public.saas_account_status(),public.saas_set_subscription(uuid,uuid,text,date,date),public.saas_renew_subscription(uuid,uuid),public.saas_suspend_subscription(uuid,boolean),public.saas_add_owner(uuid,uuid,text,text),public.saas_create_organization(text,text,uuid,text,text,uuid,text,date) to authenticated;
commit;
