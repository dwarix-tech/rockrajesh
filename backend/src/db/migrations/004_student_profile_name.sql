-- Store student_name directly on student_profiles for clear relational viewing in Postgres / Neon

ALTER TABLE student_profiles
  ADD COLUMN IF NOT EXISTS student_name TEXT;
