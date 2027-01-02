-- Student Competition Level Participation & Wins Checklist

CREATE TABLE IF NOT EXISTS student_competition_stats (
  id SERIAL PRIMARY KEY,
  student_user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  level TEXT NOT NULL,
  participated BOOLEAN NOT NULL DEFAULT FALSE,
  participations INTEGER NOT NULL DEFAULT 0,
  won INTEGER NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (student_user_id, level)
);

CREATE INDEX IF NOT EXISTS idx_stu_comp_stats_student ON student_competition_stats (student_user_id);
