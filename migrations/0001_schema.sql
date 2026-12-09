-- PlanMap schema. D1 is SQLite: every statement below is plain SQLite.
-- The outline of each lot is not here: geometry is static and ships with the code (src/data/plan.ts).

CREATE TABLE users (
  id            INTEGER PRIMARY KEY,
  username      TEXT    NOT NULL UNIQUE,
  name          TEXT    NOT NULL,
  role          TEXT    NOT NULL CHECK (role IN ('agent', 'manager')),
  password_hash TEXT    NOT NULL,
  created_at    TEXT    NOT NULL
);

CREATE TABLE lots (
  id         TEXT    PRIMARY KEY,
  block      TEXT    NOT NULL,
  number     INTEGER NOT NULL,
  area_m2    REAL    NOT NULL CHECK (area_m2 > 0),
  price_usd  INTEGER NOT NULL CHECK (price_usd > 0),
  status     TEXT    NOT NULL CHECK (status IN ('available', 'reserved', 'sold')),
  note       TEXT    NOT NULL DEFAULT '',
  -- Optimistic locking: a writer says which version it read, and the UPDATE matches only that one.
  version    INTEGER NOT NULL DEFAULT 1,
  -- Set by each write to a fresh random value, so the audit row of the same batch is written only if that write won.
  change_id  TEXT    NOT NULL DEFAULT '',
  updated_at TEXT    NOT NULL,
  updated_by INTEGER REFERENCES users (id),
  UNIQUE (block, number)
);

-- The session token itself is never stored: only its SHA-256.
CREATE TABLE sessions (
  token_hash TEXT    PRIMARY KEY,
  user_id    INTEGER NOT NULL REFERENCES users (id),
  created_at TEXT    NOT NULL,
  expires_at TEXT    NOT NULL
);

CREATE TABLE audit_log (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  at         TEXT    NOT NULL,
  user_id    INTEGER REFERENCES users (id),
  user_name  TEXT    NOT NULL,
  lot_id     TEXT    NOT NULL REFERENCES lots (id),
  action     TEXT    NOT NULL CHECK (action IN ('status', 'price', 'reset')),
  from_value TEXT    NOT NULL,
  to_value   TEXT    NOT NULL,
  note       TEXT    NOT NULL DEFAULT ''
);
CREATE INDEX audit_log_lot ON audit_log (lot_id, id);

-- The audit log is append-only in the database itself, not only in the application.
CREATE TRIGGER audit_log_no_update BEFORE UPDATE ON audit_log
BEGIN
  SELECT RAISE(ABORT, 'audit_log is append-only');
END;
CREATE TRIGGER audit_log_no_delete BEFORE DELETE ON audit_log
BEGIN
  SELECT RAISE(ABORT, 'audit_log is append-only');
END;

CREATE TABLE enquiries (
  id      INTEGER PRIMARY KEY AUTOINCREMENT,
  at      TEXT NOT NULL,
  lot_id  TEXT REFERENCES lots (id),
  name    TEXT NOT NULL,
  contact TEXT NOT NULL,
  message TEXT NOT NULL DEFAULT '',
  lang    TEXT NOT NULL DEFAULT 'en'
);

-- Fixed-window counters for the sign-in and the enquiry form. The key holds a hash, never an address.
CREATE TABLE rate_limits (
  key          TEXT    PRIMARY KEY,
  count        INTEGER NOT NULL,
  window_start INTEGER NOT NULL
);
