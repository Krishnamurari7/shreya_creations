-- Phase 1: accept the simplified seven-field public form without changing historical rows.
-- Apply before deploying the updated registration API.
alter table public.student_registrations
  alter column course_name drop not null,
  alter column city drop default;
