-- Add blood_group to users and allow multiple daily master punch-in/out sessions

ALTER TABLE users
  ADD COLUMN IF NOT EXISTS blood_group TEXT;

ALTER TABLE master_attendance
  DROP CONSTRAINT IF EXISTS master_attendance_master_user_id_work_date_key;
