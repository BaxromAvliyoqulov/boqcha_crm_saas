begin;
create table public.saas_upgrade_requests (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null unique references public.organizations(id) on delete cascade,
  plan_id uuid not null references public.saas_plans(id),
  price bigint not null check(price>0),
  duration_days integer not null check(duration_days>0),
  created_at timestamptz not null default now()
);
alter table public.saas_upgrade_requests enable row level security;
revoke all on public.saas_upgrade_requests from anon, authenticated;
grant select,insert,delete on public.saas_upgrade_requests to service_role;
grant select,delete on public.saas_upgrade_requests to authenticated;
create policy admin_requests on public.saas_upgrade_requests for all to authenticated
using ((select private.is_saas_admin())) with check (false);

-- Fulfil a request only when the requested paid subscription takes effect.
create function private.complete_upgrade_request() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if new.status='active' and not new.suspended and new.ends_on>=public.local_today() then
    delete from public.saas_upgrade_requests where org_id=new.org_id and plan_id=new.plan_id;
  end if;
  return new;
end $$;
create trigger complete_upgrade after update of plan_id,ends_on,status,suspended on public.saas_subscriptions
for each row execute function private.complete_upgrade_request();
commit;
