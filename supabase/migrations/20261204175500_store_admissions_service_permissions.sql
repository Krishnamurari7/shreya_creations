-- Owner-only server routes use the Supabase service role after checking Auth.
-- Keep direct anon and authenticated access denied.
grant select, insert, update, delete
  on public.store_admissions to service_role;
