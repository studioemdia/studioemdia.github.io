create schema if not exists studio_private;
revoke all on schema studio_private from public, anon, authenticated;
grant usage on schema studio_private to authenticated;

create function studio_private.account_active()
returns boolean language sql stable security definer
set search_path = '' as $$
  select exists (
    select 1 from auth.users u
    where u.id = (select auth.uid()) and u.deleted_at is null
    and (u.banned_until is null or u.banned_until <= now())
  )
$$;
create function studio_private.is_admin()
returns boolean language sql stable security definer
set search_path = '' as $$
  select exists (
    select 1 from auth.users u
    where u.id = (select auth.uid()) and u.deleted_at is null
    and (u.banned_until is null or u.banned_until <= now())
    and u.raw_app_meta_data ->> 'studio_role' = 'admin'
  )
$$;
revoke execute on function studio_private.account_active(), studio_private.is_admin() from public, anon;
grant execute on function studio_private.account_active(), studio_private.is_admin() to authenticated;

create table public.studio_admin_audit (
  id bigint generated always as identity primary key,
  admin_id uuid not null,
  owner_id uuid not null,
  action text not null,
  entity text not null,
  record_id text,
  occurred_at timestamptz not null default now()
);
alter table public.studio_admin_audit enable row level security;
revoke all on table public.studio_admin_audit from public, anon, authenticated;
grant insert, select on table public.studio_admin_audit to service_role;

create function studio_private.audit_admin_change()
returns trigger language plpgsql security definer
set search_path = '' as $$
declare
  owner uuid;
  row_data jsonb;
begin
  if tg_op = 'UPDATE' and old.user_id is distinct from new.user_id then
    raise exception 'Não é possível transferir um registro entre contas.' using errcode = '42501';
  end if;
  row_data := case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end;
  owner := (row_data ->> 'user_id')::uuid;
  if (select studio_private.is_admin()) and (select auth.uid()) <> owner then
    insert into public.studio_admin_audit (admin_id, owner_id, action, entity, record_id)
    values ((select auth.uid()), owner, lower(tg_op), tg_table_name, row_data ->> 'id');
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$$;
revoke execute on function studio_private.audit_admin_change() from public, anon, authenticated;

-- All users still pass their existing ownership policies. The admin can manage
-- each account's records, subject to cross-record ownership and normal triggers.
do $$
declare entity text;
begin
  foreach entity in array array['clients','products','appointments','payments','expenses','studio_settings','studio_import_receipts'] loop
    execute format('create policy studio_active_account on public.%I as restrictive for all to authenticated using ((select studio_private.account_active())) with check ((select studio_private.account_active()))', entity);
    if entity <> 'studio_import_receipts' then
      execute format('create policy studio_admin_manage on public.%I for all to authenticated using ((select studio_private.is_admin())) with check ((select studio_private.is_admin()))', entity);
      execute format('create trigger studio_audit_admin_change before insert or update or delete on public.%I for each row execute function studio_private.audit_admin_change()', entity);
    end if;
  end loop;
end;
$$;

-- These checks also bind administrative writes to a single account.
create policy studio_appointment_client_owner on public.appointments
as restrictive for all to authenticated using (true)
with check (client_id is null or exists (
  select 1 from public.clients c where c.id = appointments.client_id and c.user_id = appointments.user_id
));
create policy studio_payment_appointment_owner on public.payments
as restrictive for all to authenticated using (true)
with check (exists (
  select 1 from public.appointments a where a.id = payments.appointment_id and a.user_id = payments.user_id
));
