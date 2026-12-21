-- Phase 2 PostgreSQL Schema: Operations, Billing & Student Lifecycle

CREATE TYPE enrollment_status AS ENUM ('active', 'paused', 'completed', 'dropped');
CREATE TYPE fee_bucket AS ENUM ('advance', 'monthly', 'uniform', 'extra');
CREATE TYPE invoice_status AS ENUM ('advance', 'paid', 'pending', 'partial');
CREATE TYPE attendance_mark AS ENUM ('present', 'absent', 'excused');
CREATE TYPE award_category AS ENUM ('competition', 'first_prize', 'medal', 'shawl', 'memento', 'certificate');

CREATE TABLE IF NOT EXISTS student_enrollments (
  id SERIAL PRIMARY KEY,
  student_user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  branch_id INTEGER NOT NULL REFERENCES branches(id) ON DELETE RESTRICT,
  course_name TEXT NOT NULL,
  master_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  status enrollment_status NOT NULL DEFAULT 'active',
  enrolled_at DATE NOT NULL DEFAULT CURRENT_DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (student_user_id, course_name)
);

CREATE INDEX IF NOT EXISTS idx_enrollments_student ON student_enrollments (student_user_id);
CREATE INDEX IF NOT EXISTS idx_enrollments_branch ON student_enrollments (branch_id);

CREATE TABLE IF NOT EXISTS fee_plans (
  id SERIAL PRIMARY KEY,
  student_user_id INTEGER NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  branch_id INTEGER NOT NULL REFERENCES branches(id) ON DELETE RESTRICT,
  cycle_day INTEGER NOT NULL DEFAULT 1,
  monthly_amount NUMERIC(10, 2) NOT NULL DEFAULT 1500,
  sibling_concession NUMERIC(10, 2) NOT NULL DEFAULT 0,
  concession_notes TEXT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS fee_invoices (
  id SERIAL PRIMARY KEY,
  student_user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  branch_id INTEGER NOT NULL REFERENCES branches(id) ON DELETE RESTRICT,
  billing_cycle_date DATE NOT NULL,
  period_label TEXT NOT NULL,
  amount_due NUMERIC(10, 2) NOT NULL,
  amount_paid NUMERIC(10, 2) NOT NULL DEFAULT 0,
  bucket fee_bucket NOT NULL DEFAULT 'monthly',
  status invoice_status NOT NULL DEFAULT 'pending',
  due_date DATE NOT NULL,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_fee_invoices_student ON fee_invoices (student_user_id, status);
CREATE INDEX IF NOT EXISTS idx_fee_invoices_branch ON fee_invoices (branch_id, status);

CREATE TABLE IF NOT EXISTS fee_payments (
  id SERIAL PRIMARY KEY,
  invoice_id INTEGER NOT NULL REFERENCES fee_invoices(id) ON DELETE CASCADE,
  student_user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  amount_paid NUMERIC(10, 2) NOT NULL,
  payment_method TEXT NOT NULL DEFAULT 'Cash',
  receipt_number TEXT NOT NULL UNIQUE,
  paid_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  recorded_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  notes TEXT
);

CREATE TABLE IF NOT EXISTS batches (
  id SERIAL PRIMARY KEY,
  branch_id INTEGER NOT NULL REFERENCES branches(id) ON DELETE RESTRICT,
  name TEXT NOT NULL,
  course_name TEXT NOT NULL,
  master_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  schedule_days TEXT NOT NULL DEFAULT 'Mon, Wed, Fri',
  start_time TEXT NOT NULL DEFAULT '05:00 PM',
  end_time TEXT NOT NULL DEFAULT '06:00 PM',
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_batches_branch ON batches (branch_id);
CREATE INDEX IF NOT EXISTS idx_batches_master ON batches (master_user_id);

CREATE TABLE IF NOT EXISTS batch_students (
  batch_id INTEGER NOT NULL REFERENCES batches(id) ON DELETE CASCADE,
  student_user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  assigned_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (batch_id, student_user_id)
);

CREATE TABLE IF NOT EXISTS student_attendance (
  id SERIAL PRIMARY KEY,
  batch_id INTEGER NOT NULL REFERENCES batches(id) ON DELETE CASCADE,
  student_user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  attendance_date DATE NOT NULL DEFAULT CURRENT_DATE,
  status attendance_mark NOT NULL DEFAULT 'present',
  marked_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (batch_id, student_user_id, attendance_date)
);

CREATE INDEX IF NOT EXISTS idx_stu_att_student ON student_attendance (student_user_id);

CREATE TABLE IF NOT EXISTS student_evaluations (
  id SERIAL PRIMARY KEY,
  student_user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  branch_id INTEGER REFERENCES branches(id) ON DELETE SET NULL,
  stage_presence INTEGER NOT NULL DEFAULT 8,
  discipline INTEGER NOT NULL DEFAULT 8,
  expressions INTEGER NOT NULL DEFAULT 8,
  confidence INTEGER NOT NULL DEFAULT 8,
  uniform_compliance INTEGER NOT NULL DEFAULT 8,
  deductions INTEGER NOT NULL DEFAULT 0,
  notes TEXT,
  evaluated_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  evaluated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS student_awards (
  id SERIAL PRIMARY KEY,
  student_user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  category award_category NOT NULL DEFAULT 'certificate',
  event_name TEXT,
  award_date DATE,
  notes TEXT,
  recorded_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS master_awards (
  id SERIAL PRIMARY KEY,
  master_user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  category award_category NOT NULL DEFAULT 'certificate',
  event_name TEXT,
  award_date DATE,
  notes TEXT,
  recorded_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
