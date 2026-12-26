-- roll_no is the real identity: two students can share a name.
CREATE TABLE IF NOT EXISTS students (
  roll_no      INT PRIMARY KEY,
  name         TEXT NOT NULL,
  batch        TEXT NOT NULL,
  parent_email TEXT,
  token        TEXT NOT NULL UNIQUE          -- the secret part of the parent link
);

-- The owner and the teachers. A teacher belongs to one subject.
CREATE TABLE IF NOT EXISTS users (
  username      TEXT PRIMARY KEY,
  name          TEXT NOT NULL,
  role          TEXT NOT NULL CHECK (role IN ('owner', 'teacher')),
  subject       TEXT,
  password_hash TEXT NOT NULL,
  CHECK ((role = 'teacher') = (subject IS NOT NULL))
);

-- One row per student and subject, so a second upload has nothing to double.
--   absent   a fact of its own, never a zero
--   marks    the raw marks per part, e.g. {"q1": 8, "q2": 4, "q3": 8, "q4": 4}
--   by_hand  a person typed this in; a later file upload will not overwrite it
--   version  goes up by one on every change; an edit must name the version it started from
CREATE TABLE IF NOT EXISTS scores (
  roll_no    INT  NOT NULL REFERENCES students(roll_no),
  subject    TEXT NOT NULL,
  absent     BOOLEAN NOT NULL DEFAULT false,
  marks      JSONB NOT NULL DEFAULT '{}',
  by_hand    BOOLEAN NOT NULL DEFAULT false,
  version    INT NOT NULL DEFAULT 1,
  updated_by TEXT NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (roll_no, subject)
);

-- Rows of an uploaded file that a person has to decide about.
CREATE TABLE IF NOT EXISTS review_items (
  id        SERIAL PRIMARY KEY,
  subject   TEXT NOT NULL,
  source    TEXT NOT NULL,
  roll_no   INT,                              -- empty when we could not tell which student it is
  row_label TEXT NOT NULL,
  reason    TEXT NOT NULL,
  raw       JSONB NOT NULL,
  dismissed BOOLEAN NOT NULL DEFAULT false,   -- a person has dealt with it; a re-upload will not bring it back
  UNIQUE (subject, row_label, reason)
);

-- Who changed what, from what, to what. Rows are only ever added.
CREATE TABLE IF NOT EXISTS audit_log (
  id        BIGSERIAL PRIMARY KEY,
  at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  who       TEXT NOT NULL,
  source    TEXT NOT NULL,                    -- a file name, or "edited on screen"
  roll_no   INT  NOT NULL,
  subject   TEXT NOT NULL,
  component TEXT NOT NULL,
  old_value TEXT,
  new_value TEXT
);
