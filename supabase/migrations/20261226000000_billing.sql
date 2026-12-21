begin;
create table public.billing_config (
  id int primary key default 1 check(id=1),
  phone text not null default '', username text not null default '',
  pay_url text not null default '', qr text not null default '',
  bot_token text, secret text, chat_id text, admin_id uuid references public.saas_admins(id) on delete set null
);
insert into public.billing_config(id) values(1);
create table public.saas_payments (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations(id) on delete cascade,
  plan_id uuid not null references public.saas_plans(id),
  org_name text not null, owner_name text not null, phone text not null, plan_name text not null,
  price bigint not null check(price>0), days int not null check(days between 1 and 3660),
  receipt text not null, fingerprint text not null, sub_version timestamptz not null,
  state text not null default 'pending' check(state in ('pending','approved','rejected')),
  created_at timestamptz not null default now(), decided_at timestamptz,
  actor uuid references auth.users(id) on delete set null, channel text, notified boolean not null default false
);
create unique index one_pending on public.saas_payments(org_id) where state='pending';
create unique index one_receipt on public.saas_payments(fingerprint) where state<>'rejected';
create index payment_history on public.saas_payments(org_id,created_at desc);
alter table public.billing_config enable row level security;
alter table public.saas_payments enable row level security;
revoke all on public.billing_config,public.saas_payments from public,anon,authenticated;
grant select,update on public.billing_config to service_role;
grant select,insert,update on public.saas_payments to service_role;

create function public.decide_payment(pid uuid, reviewer uuid, approve boolean, source text)
returns text language plpgsql security definer set search_path='' as $$
declare p public.saas_payments; s public.saas_subscriptions; d date:=public.local_today(); last_day date;
begin
  if source not in ('panel','telegram') or not exists(select 1 from public.saas_admins where id=reviewer and active)
    then raise exception 'unauthorized'; end if;
  select * into strict p from public.saas_payments where id=pid for update;
  if p.state<>'pending' then return p.state; end if;
  if approve then
    select * into strict s from public.saas_subscriptions where org_id=p.org_id for update;
    if s.suspended or s.starts_on>d or s.updated_at<>p.sub_version then return 'conflict'; end if;
    perform 1 from public.saas_plans where id=p.plan_id and active and price=p.price and duration_days=p.days for share;
    if not found then return 'conflict'; end if;
    last_day:=d+p.days-1;
    if s.plan_id=p.plan_id and s.status='active' and s.ends_on>=d then
      last_day:=s.ends_on+p.days;
      d:=s.starts_on;
    end if;
    update public.saas_subscriptions set plan_id=p.plan_id,status='active',starts_on=d,ends_on=last_day,
      price=p.price,updated_at=now() where org_id=p.org_id;
  end if;
  update public.saas_payments set state=case when approve then 'approved' else 'rejected' end,
    actor=reviewer,channel=source,decided_at=now() where id=pid returning state into p.state;
  return p.state;
end $$;
revoke all on function public.decide_payment(uuid,uuid,boolean,text) from public,anon,authenticated;
grant execute on function public.decide_payment(uuid,uuid,boolean,text) to service_role;
commit;
