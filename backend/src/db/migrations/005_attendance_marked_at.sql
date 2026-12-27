-- Track exact timestamp when student attendance is marked or updated

ALTER TABLE student_attendance
  ADD COLUMN IF NOT EXISTS marked_at TIMESTAMPTZ NOT NULL DEFAULT NOW();
