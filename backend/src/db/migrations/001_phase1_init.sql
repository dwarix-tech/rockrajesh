-- Phase 1 PostgreSQL Schema for Rock Rajesh Academy

CREATE TYPE user_role AS ENUM ('super_admin', 'branch_admin', 'master', 'student_parent');
CREATE TYPE account_status AS ENUM ('pending_approval', 'active', 'inactive');

CREATE TABLE IF NOT EXISTS branches (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  base_code INTEGER NOT NULL UNIQUE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS users (
  id SERIAL PRIMARY KEY,
  academy_id TEXT NOT NULL UNIQUE,
  role user_role NOT NULL,
  branch_id INTEGER REFERENCES branches(id) ON DELETE RESTRICT,
  full_name TEXT NOT NULL,
  mobile_number TEXT NOT NULL UNIQUE,
  email TEXT UNIQUE,
  password_hash TEXT NOT NULL,
  photo_url TEXT,
  photo_public_id TEXT,
  status account_status NOT NULL DEFAULT 'pending_approval',
  created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  last_login_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS id_sequences (
  branch_id INTEGER NOT NULL REFERENCES branches(id) ON DELETE CASCADE,
  year INTEGER NOT NULL,
  role user_role NOT NULL,
  last_seq INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (branch_id, year, role)
);

CREATE TABLE IF NOT EXISTS student_profiles (
  user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  gender TEXT,
  date_of_birth DATE,
  guardian_name TEXT,
  guardian_rel TEXT,
  alt_mobile TEXT,
  address TEXT,
  joining_date DATE
);

CREATE TABLE IF NOT EXISTS master_profiles (
  user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  specialization TEXT,
  monthly_salary NUMERIC(10, 2),
  joining_date DATE
);

CREATE INDEX IF NOT EXISTS idx_users_role_status ON users (role, status);
CREATE INDEX IF NOT EXISTS idx_users_branch_id ON users (branch_id);

CREATE TABLE IF NOT EXISTS enquiries (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  phone TEXT NOT NULL,
  branch TEXT,
  message TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'new',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);


CREATE TABLE IF NOT EXISTS master_attendance_logs (
  id SERIAL PRIMARY KEY,
  master_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  branch_id INTEGER REFERENCES branches(id) ON DELETE SET NULL,
  work_date DATE NOT NULL DEFAULT CURRENT_DATE,
  punch_in_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  punch_out_at TIMESTAMPTZ,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_master_att_master_date ON master_attendance_logs (master_id, work_date);

CREATE TABLE IF NOT EXISTS master_choreographies (
  id SERIAL PRIMARY KEY,
  master_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  branch_id INTEGER REFERENCES branches(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'Classical / Stage',
  progress_pct INTEGER NOT NULL DEFAULT 0,
  students_count INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
