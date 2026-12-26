-- One row per student. roll_no is the real identity (two students share a name).
CREATE TABLE IF NOT EXISTS students (
  roll_no      INT PRIMARY KEY,
  name         TEXT NOT NULL,
  batch        TEXT NOT NULL,
  parent_email TEXT,
  token        TEXT UNIQUE NOT NULL          -- secret part of the parent link
);

-- One row per student + subject + part (physics: q1..q4, chemistry: part_a/part_b).
-- The primary key is what stops a re-upload from doubling anything.
CREATE TABLE IF NOT EXISTS marks (
  roll_no    INT  NOT NULL REFERENCES students(roll_no),
  subject    TEXT NOT NULL,
  component  TEXT NOT NULL,
  value      NUMERIC NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (roll_no, subject, component)
);

-- Absent is its own fact, never a zero.
CREATE TABLE IF NOT EXISTS absences (
  roll_no INT  NOT NULL REFERENCES students(roll_no),
  subject TEXT NOT NULL,
  PRIMARY KEY (roll_no, subject)
);

-- Rows from a file that we refuse to guess about. A person must decide.
CREATE TABLE IF NOT EXISTS review_items (
  id         SERIAL PRIMARY KEY,
  subject    TEXT NOT NULL,
  source     TEXT NOT NULL,
  row_label  TEXT NOT NULL,
  reason     TEXT NOT NULL,
  raw        JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Who changed what, from what, to what.
CREATE TABLE IF NOT EXISTS audit_log (
  id        SERIAL PRIMARY KEY,
  at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  who       TEXT NOT NULL,
  source    TEXT NOT NULL,
  roll_no   INT  NOT NULL,
  subject   TEXT NOT NULL,
  component TEXT NOT NULL,
  old_value TEXT,
  new_value TEXT
);
