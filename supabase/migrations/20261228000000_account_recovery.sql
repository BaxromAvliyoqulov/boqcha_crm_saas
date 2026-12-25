begin;
create table public.account_recovery (
  user_id uuid primary key references auth.users(id) on delete cascade,
  digest text unique not null check(length(digest)=64),
  expires_at timestamptz not null
);
alter table public.account_recovery enable row level security;
revoke all on public.account_recovery from public,anon,authenticated;
grant select,insert,update,delete on public.account_recovery to service_role;
create function private.invalidate_recovery() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  delete from public.account_recovery where user_id=new.id;
  return new;
end $$;
create trigger invalidate_recovery after update of encrypted_password,email on auth.users
for each row when (old.encrypted_password is distinct from new.encrypted_password or old.email is distinct from new.email)
execute function private.invalidate_recovery();
commit;
