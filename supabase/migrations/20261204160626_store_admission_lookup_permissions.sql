-- The owner-checked store approval route reads registration and optional batch.
-- Supabase service_role bypasses RLS but still needs table-level SELECT grants.
grant select on public.student_registrations, public.batches to service_role;
