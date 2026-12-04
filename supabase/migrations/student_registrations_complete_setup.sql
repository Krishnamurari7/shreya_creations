-- Current seven-field registration setup for new installations.
-- Historical enrollment and invoice migrations are superseded by
-- 20261204160040_registration_seven_fields.sql on existing installations.

create table if not exists public.student_registrations (
  id              uuid primary key default gen_random_uuid(),
  created_at      timestamptz not null default now(),

  name            text not null,
  phone           text not null,
  email           text,
  date_of_birth   date,
  gender          text,
  guardian_name   text,
  whatsapp_phone  text
);

create index if not exists student_registrations_created_at_idx
  on public.student_registrations (created_at desc);

alter table public.student_registrations enable row level security;

drop policy if exists "registrations_public_insert" on public.student_registrations;
create policy "registrations_public_insert"
  on public.student_registrations for insert
  to anon
  with check (true);

drop policy if exists "registrations_admin_select" on public.student_registrations;
create policy "registrations_admin_select"
  on public.student_registrations for select
  to authenticated
  using (public.is_admin());

drop policy if exists "registrations_admin_update" on public.student_registrations;
create policy "registrations_admin_update"
  on public.student_registrations for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "registrations_admin_delete" on public.student_registrations;
create policy "registrations_admin_delete"
  on public.student_registrations for delete
  to authenticated
  using (public.is_admin());

revoke select, insert, truncate, references, trigger on public.student_registrations from anon;
grant insert (name, guardian_name, date_of_birth, gender, phone, whatsapp_phone, email)
  on public.student_registrations to anon;
revoke truncate, references, trigger on public.student_registrations from authenticated;
grant select, insert, update, delete on public.student_registrations to authenticated;
