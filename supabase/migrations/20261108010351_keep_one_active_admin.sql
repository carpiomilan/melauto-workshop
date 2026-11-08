-- Admins manage staff in the app now, so make lock-out impossible: the last active admin
-- can't be demoted, deactivated or deleted (including by deleting their login, which
-- cascades to staff). Applies to everyone, including SQL run as postgres.
create function private.keep_one_active_admin()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.role = 'admin' and old.active
     and (tg_op = 'DELETE' or new.role <> 'admin' or not new.active)
     and not exists (
       select 1 from public.staff s where s.role = 'admin' and s.active and s.id <> old.id
     ) then
    raise exception 'There must always be at least one active admin. Make someone else an admin first.';
  end if;
  return coalesce(new, old);
end
$$;

revoke all on function private.keep_one_active_admin() from public, anon, authenticated;

create trigger staff_keep_one_active_admin before update or delete on public.staff
  for each row execute function private.keep_one_active_admin();
