-- Phase 3 PostgreSQL Schema: Branch-Scoped Student & Master Attendance

CREATE INDEX IF NOT EXISTS idx_stu_att_batch_date
  ON student_attendance (batch_id, attendance_date);

CREATE INDEX IF NOT EXISTS idx_stu_att_stu_date
  ON student_attendance (student_user_id, attendance_date);

CREATE TABLE IF NOT EXISTS master_attendance (
  id SERIAL PRIMARY KEY,
  master_user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  branch_id INTEGER REFERENCES branches(id) ON DELETE SET NULL,
  work_date DATE NOT NULL DEFAULT CURRENT_DATE,
  punch_in_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  punch_out_at TIMESTAMPTZ,
  total_minutes INTEGER NOT NULL DEFAULT 0,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (master_user_id, work_date)
);

CREATE INDEX IF NOT EXISTS idx_master_attendance_branch_date
  ON master_attendance (branch_id, work_date);

CREATE INDEX IF NOT EXISTS idx_master_attendance_master_date
  ON master_attendance (master_user_id, work_date);
