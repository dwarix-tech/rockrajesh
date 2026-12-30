-- Allow per-course performance evaluations for multi-course students

ALTER TABLE student_evaluations
  ADD COLUMN IF NOT EXISTS course_name TEXT;
