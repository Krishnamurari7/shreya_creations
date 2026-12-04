-- Phase 2: apply after the updated API is live. Keep existing RLS policies and admin access.
-- An anonymous visitor can submit only the seven applicant fields plus safe page metadata.
revoke insert, truncate, references, trigger
  on public.student_registrations from anon;
grant insert (name, guardian_name, date_of_birth, gender, phone,
  whatsapp_phone, email, locale, source_page)
  on public.student_registrations to anon;

-- Staff CRUD continues through the existing public.is_admin() RLS policies.
-- These DDL-like privileges are unnecessary for the authenticated role.
revoke truncate, references, trigger
  on public.student_registrations from authenticated;
