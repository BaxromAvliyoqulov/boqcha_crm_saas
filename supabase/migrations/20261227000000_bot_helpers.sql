begin;
create table public.bot_helpers (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.saas_admins(id) on delete cascade,
  label text not null check(length(label) between 1 and 60),
  invite text unique, expires_at timestamptz not null,
  chat_id text unique, account text,
  enabled boolean not null default false,
  created_at timestamptz not null default now(),
  check(not enabled or (chat_id is not null and invite is null))
);
alter table public.bot_helpers enable row level security;
revoke all on public.bot_helpers from public,anon,authenticated;
grant select,insert,update,delete on public.bot_helpers to service_role;
create function private.reset_bot_helpers() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if old.secret is distinct from new.secret or old.admin_id is distinct from new.admin_id or old.chat_id is distinct from new.chat_id then
    delete from public.bot_helpers;
  end if;
  return new;
end $$;
create trigger reset_bot_helpers after update on public.billing_config
for each row execute function private.reset_bot_helpers();
commit;
