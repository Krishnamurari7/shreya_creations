-- Keep only the seven applicant fields plus id and created_at for record identity.
-- The owner-approved student-store admission moves to store_admissions.
-- This migration intentionally deletes values in the removed registration columns.

create table public.store_admissions (
  registration_id uuid primary key references public.student_registrations(id),
  course_id uuid not null references public.courses(id),
  approved_by uuid references auth.users(id),
  approved_at timestamptz not null default now()
);

-- Preserve approvals used by any existing verified student-store accounts.
insert into public.store_admissions (registration_id, course_id)
select id, course_id from public.student_registrations
where status = 'admitted' and course_id is not null;

alter table public.store_admissions enable row level security;
revoke all on public.store_admissions from public, anon, authenticated;

-- A verified account must always point at an owner-approved admission.
alter table public.store_student_links
  add constraint store_student_links_admission_fkey
  foreign key (registration_id) references public.store_admissions(registration_id);

-- Preserve the existing checkout function and its security settings while changing
-- only its admission lookup. Abort if the deployed function differs from the audited one.
do $migration$
declare
  definition text;
  old_join constant text := 'join public.student_registrations sr on sr.id = sl.registration_id';
  new_join constant text := 'join public.store_admissions sa on sa.registration_id = sl.registration_id';
  old_check constant text := 'where sl.user_id = p_user_id and sr.status = ''admitted'' and sr.course_id is not null';
  new_check constant text := 'where sl.user_id = p_user_id and sa.course_id is not null';
begin
  select pg_get_functiondef(p.oid) into definition
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public' and p.proname = 'store_place_offline_order';
  if definition is null or position(old_join in definition) = 0 or position(old_check in definition) = 0 then
    raise exception 'Store checkout function differs from audited definition; migration stopped';
  end if;
  execute replace(replace(definition, old_join, new_join), old_check, new_check);
end;
$migration$;

alter table public.student_registrations
  drop column updated_at,
  drop column address,
  drop column city,
  drop column course_id,
  drop column course_name,
  drop column course_slug,
  drop column preferred_batch,
  drop column education,
  drop column aadhaar_last4,
  drop column referral_source,
  drop column message,
  drop column locale,
  drop column source_page,
  drop column status,
  drop column admission_number,
  drop column is_read,
  drop column notes,
  drop column district,
  drop column state,
  drop column pin_code,
  drop column course_mode,
  drop column fee_discount,
  drop column experience,
  drop column sewing_machine,
  drop column previous_training,
  drop column documents_submitted,
  drop column passport_photo_url,
  drop column invoice_no,
  drop column form_date,
  drop column course_code,
  drop column duration_months,
  drop column start_date,
  drop column end_date,
  drop column fee_course,
  drop column fee_registration,
  drop column fee_material,
  drop column fee_gst_percent,
  drop column fee_gst_amount,
  drop column fee_total,
  drop column installment_1_due,
  drop column installment_1_amount,
  drop column installment_1_paid,
  drop column installment_2_due,
  drop column installment_2_amount,
  drop column installment_2_paid,
  drop column installment_3_due,
  drop column installment_3_amount,
  drop column installment_3_paid,
  drop column payment_mode,
  drop column amount_received,
  drop column payment_received_date,
  drop column received_by;

-- Abort and roll back if an unexpected legacy column remains.
do $migration$
declare actual text[];
begin
  select array_agg(column_name order by column_name) into actual
  from information_schema.columns
  where table_schema = 'public' and table_name = 'student_registrations';
  if actual is distinct from array[
    'created_at', 'date_of_birth', 'email', 'gender', 'guardian_name',
    'id', 'name', 'phone', 'whatsapp_phone'
  ] then
    raise exception 'Unexpected registration columns remain: %', actual;
  end if;
end;
$migration$;

revoke insert on public.student_registrations from anon;
grant insert (name, guardian_name, date_of_birth, gender, phone, whatsapp_phone, email)
  on public.student_registrations to anon;
