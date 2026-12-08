-- Migration 016: Support Advanced UK Accountancy — Track B · Tax Investigations & Disputes (Course 3)
-- Expands quiz_attempts.module_id constraint to accept:
--   Course 1 (m01-m87)
--   Course 2 Virtual CFO (f1-f8, a1, a2, a3a, a3-a20)
--   Course 3 Tax Investigations & Disputes (b1-b20)
-- Self-contained & idempotent (safe to run whether or not Migration 015 was already applied).

begin;

do $$
declare
  constraint_rec record;
begin
  for constraint_rec in
    select conname
    from pg_constraint
    where conrelid = 'public.quiz_attempts'::regclass
      and contype = 'c'
      and pg_get_constraintdef(oid) like '%module_id%'
  loop
    execute format(
      'alter table public.quiz_attempts drop constraint %I',
      constraint_rec.conname
    );
  end loop;
end $$;

alter table public.quiz_attempts
  add constraint quiz_attempts_module_id_check
  check (module_id ~ '^(m(0[1-9]|[1-7][0-9]|8[0-7])|f[1-8]|a(3a|[1-9]|1[0-9]|20)|b([1-9]|1[0-9]|20))$');

create index if not exists certificates_student_course_idx
  on public.certificates (student_id, course_title);

notify pgrst, 'reload schema';

commit;
