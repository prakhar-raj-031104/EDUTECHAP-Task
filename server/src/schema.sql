-- roll_no is the real identity: two students can share a name.
CREATE TABLE IF NOT EXISTS students (
  roll_no      INT PRIMARY KEY,
  name         TEXT NOT NULL,
  batch        TEXT NOT NULL,
  parent_email TEXT,
  token        TEXT NOT NULL UNIQUE          -- the secret part of the parent link
);

-- One row per student, subject and part (physics q1..q4, chemistry part_a/part_b).
-- The primary key is what makes a second upload of the same file change nothing.
CREATE TABLE IF NOT EXISTS marks (
  roll_no    INT  NOT NULL REFERENCES students(roll_no),
  subject    TEXT NOT NULL,
  component  TEXT NOT NULL,
  value      NUMERIC NOT NULL CHECK (value >= 0),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (roll_no, subject, component)
);

-- Absent is a fact of its own, never a zero.
CREATE TABLE IF NOT EXISTS absences (
  roll_no INT  NOT NULL REFERENCES students(roll_no),
  subject TEXT NOT NULL,
  PRIMARY KEY (roll_no, subject)
);

-- Rows from the latest file of each subject that a person has to decide about.
CREATE TABLE IF NOT EXISTS review_items (
  id        SERIAL PRIMARY KEY,
  subject   TEXT NOT NULL,
  source    TEXT NOT NULL,
  row_label TEXT NOT NULL,
  reason    TEXT NOT NULL,
  raw       JSONB NOT NULL
);

-- Who changed what, from what, to what. Rows are only ever added.
CREATE TABLE IF NOT EXISTS audit_log (
  id        BIGSERIAL PRIMARY KEY,
  at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  who       TEXT NOT NULL,
  source    TEXT NOT NULL,
  roll_no   INT  NOT NULL,
  subject   TEXT NOT NULL,
  component TEXT NOT NULL,
  old_value TEXT,
  new_value TEXT
);
