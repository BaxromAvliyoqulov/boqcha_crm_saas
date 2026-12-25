begin;
alter table public.saas_payments add column paid_on date, add column payment_ref text, add column manual_note text;
create unique index manual_reference on public.saas_payments(org_id,lower(payment_ref)) where payment_ref is not null;
create table public.saas_schedule (
 id uuid primary key, org_id uuid not null references public.organizations on delete cascade,
 plan_id uuid not null references public.saas_plans, starts_on date not null, ends_on date not null check(ends_on>=starts_on),
 price bigint not null, state text not null default 'planned' check(state in ('planned','applied','cancelled')),
 actor uuid references auth.users on delete set null, created_at timestamptz not null default now(),
 cancelled_by uuid references auth.users on delete set null, resolved_at timestamptz
);
create unique index next_subscription on public.saas_schedule(org_id) where state='planned';
create index due_subscription on public.saas_schedule(starts_on) where state='planned';
alter table public.saas_schedule enable row level security;
revoke all on public.saas_schedule from public,anon,authenticated;
grant select on public.saas_schedule to authenticated;
create policy platform_read on public.saas_schedule for select to authenticated using(private.is_saas_admin());

-- Both the scheduler and billing lock subscriptions first. Suspension is independent of the plan.
create function public.apply_due_schedules() returns void language plpgsql security definer set search_path='' as $$
declare d date:=public.local_today(); org uuid; platform boolean:=private.is_saas_admin(); item public.saas_schedule;
begin
 if not platform then select org_id into org from public.profiles where id=auth.uid() and access_enabled; end if;
 for item in select q.* from public.saas_schedule q join public.saas_subscriptions s on s.org_id=q.org_id
   where q.state='planned' and q.starts_on<=d and (platform or q.org_id=org)
   order by q.org_id for update of s,q loop
   update public.saas_schedule set state='applied',resolved_at=now() where id=item.id and state='planned';
   if found then
     update public.saas_subscriptions set plan_id=item.plan_id,status='active',starts_on=item.starts_on,
       ends_on=item.ends_on,price=item.price,updated_at=now() where org_id=item.org_id;
   end if;
 end loop;
end $$;

create function private.protect_schedule() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if tg_table_name='saas_plans' then
   if not new.active and exists(select from public.saas_schedule where state='planned' and plan_id=new.id)
     then raise exception 'scheduled'; end if;
 elsif (new.starts_on,new.ends_on,new.plan_id,new.status,new.price) is distinct from
       (old.starts_on,old.ends_on,old.plan_id,old.status,old.price) then
   if exists(select from public.saas_schedule where state='planned' and org_id=new.org_id)
     then raise exception 'scheduled'; end if;
 end if;
 return new;
end $$;
create trigger protect_schedule before update on public.saas_subscriptions for each row execute function private.protect_schedule();
create trigger protect_schedule before update of active on public.saas_plans for each row execute function private.protect_schedule();

create function public.cancel_schedule(booking uuid) returns void language plpgsql security definer set search_path='' as $$
begin
 if not private.is_saas_admin() then raise exception 'not allowed'; end if;
 update public.saas_schedule set state='cancelled',cancelled_by=auth.uid(),resolved_at=now()
 where id=booking and state='planned' and starts_on>public.local_today();
 if not found then raise exception 'stale'; end if;
end $$;

create function public.book_subscription(booking uuid,organization uuid,tariff uuid,amount bigint,term int,
 operation text,entry_day date,reference_no text,memo text,version_stamp timestamptz)
returns void language plpgsql security definer set search_path='' as $$
declare s public.saas_subscriptions; p public.saas_plans; d date:=public.local_today(); extend boolean;
begin
 if not private.is_saas_admin() then raise exception 'not allowed'; end if;
 select * into strict s from public.saas_subscriptions where org_id=organization for update;
 if exists(select from public.saas_payments where id=booking and org_id=organization and plan_id=tariff and channel=operation
   and price=amount and days=term and paid_on=entry_day and payment_ref=btrim(reference_no) and manual_note=btrim(memo))
   or (operation='schedule' and exists(select from public.saas_schedule where id=booking and org_id=organization
     and plan_id=tariff and starts_on=entry_day and ends_on=entry_day+term-1 and price=amount and state<>'cancelled')) then return; end if;
 if s.updated_at is distinct from version_stamp or entry_day is null then raise exception 'stale'; end if;
 select * into p from public.saas_plans where id=tariff and active and price=amount and duration_days=term for share;
 if not found then raise exception 'stale'; end if;
 if exists(select from public.saas_schedule where org_id=organization and state='planned') then raise exception 'scheduled'; end if;
 if exists(select from public.saas_payments where org_id=organization and state='pending') then raise exception 'pending'; end if;
 if operation='schedule' then
   if entry_day<=d or entry_day<=s.ends_on then raise exception 'overlap'; end if;
   insert into public.saas_schedule(id,org_id,plan_id,starts_on,ends_on,price,actor)
     values(booking,organization,p.id,entry_day,entry_day+term-1,p.price,auth.uid());
   return;
 end if;
 if operation is null or operation not in ('cash','card','transfer') or entry_day>d or amount<=0 or s.suspended or s.starts_on>d
    or coalesce(length(btrim(reference_no)),0) not between 1 and 80 or length(memo)>300 then raise exception 'invalid payment'; end if;
 insert into public.saas_payments(id,org_id,plan_id,org_name,owner_name,phone,plan_name,price,days,receipt,fingerprint,
   sub_version,state,decided_at,actor,channel,paid_on,payment_ref,manual_note)
 select booking,o.id,p.id,o.name,coalesce((select full_name from public.profiles where org_id=o.id and role='owner' order by id limit 1),''),
   coalesce(o.contact_phone,''),p.name,p.price,term,'','manual:'||booking,s.updated_at,'approved',now(),auth.uid(),operation,entry_day,btrim(reference_no),btrim(memo)
 from public.organizations o where o.id=organization;
 extend:=s.plan_id=p.id and s.status='active' and s.ends_on>=d;
 update public.saas_subscriptions set plan_id=p.id,price=p.price,status='active',updated_at=now(),
   starts_on=case when extend then s.starts_on else d end,ends_on=(case when extend then s.ends_on else d-1 end)+term
   where org_id=organization;
end $$;
revoke all on function public.apply_due_schedules(),public.cancel_schedule(uuid),public.book_subscription(uuid,uuid,uuid,bigint,int,text,date,text,text,timestamptz) from public,anon;
grant execute on function public.apply_due_schedules(),public.cancel_schedule(uuid),public.book_subscription(uuid,uuid,uuid,bigint,int,text,date,text,text,timestamptz) to authenticated;
create function private.check_receipt_schedule() returns trigger language plpgsql security definer set search_path='' as $$
begin
 perform 1 from public.saas_subscriptions where org_id=new.org_id for update;
 if exists(select from public.saas_schedule where org_id=new.org_id and state='planned') then raise exception 'scheduled'; end if;
 return new;
end $$;
create trigger check_receipt_schedule before insert on public.saas_payments for each row when (new.state='pending') execute function private.check_receipt_schedule();

create function public.platform_totals() returns jsonb language sql stable security definer set search_path='' as $$
 with entries as (
   select price,state,paid_on,coalesce(paid_on,(decided_at at time zone 'Asia/Tashkent')::date) as day,
     date_trunc('month',public.local_today()::timestamp)::date as first_day
   from public.saas_payments where private.is_saas_admin()
 )
 select jsonb_build_object(
   'pending',count(*) filter(where state='pending'),
   'income',coalesce(sum(price) filter(where state='approved' and day>=first_day and day<=public.local_today()),0),
   'manual',coalesce(sum(price) filter(where state='approved' and paid_on>=first_day and paid_on<=public.local_today()),0),
   'prior',coalesce(sum(price) filter(where state='approved' and day>=first_day-interval '1 month' and day<first_day),0)
 ) from entries
$$;
revoke all on function public.platform_totals() from public,anon;
grant execute on function public.platform_totals() to authenticated;
commit;
