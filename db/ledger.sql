CREATE TABLE IF NOT EXISTS ledger_sessions (
  played_on date PRIMARY KEY,
  attendance_count integer NOT NULL CHECK (attendance_count >= 0),
  attendees jsonb NOT NULL CHECK (jsonb_typeof(attendees) = 'array' AND jsonb_array_length(attendees) <= attendance_count),
  paid_absence_count integer CHECK (paid_absence_count >= 0),
  paid_absences jsonb NOT NULL CHECK (jsonb_typeof(paid_absences) = 'array' AND (paid_absence_count IS NULL OR jsonb_array_length(paid_absences) <= paid_absence_count)),
  revenue integer NOT NULL CHECK (revenue >= 0),
  court_cost integer NOT NULL CHECK (court_cost >= 0),
  shuttle_cost integer NOT NULL CHECK (shuttle_cost >= 0),
  water_cost integer CHECK (water_cost >= 0),
  other_cost integer NOT NULL CHECK (other_cost >= 0),
  provisional boolean NOT NULL CHECK (provisional OR water_cost IS NOT NULL),
  note text
);

ALTER TABLE ledger_sessions
  ADD COLUMN IF NOT EXISTS attendee_plans jsonb NOT NULL DEFAULT '{}'::jsonb
    CHECK (jsonb_typeof(attendee_plans) = 'object'),
  ADD COLUMN IF NOT EXISTS free_attendees jsonb NOT NULL DEFAULT '[]'::jsonb
    CHECK (jsonb_typeof(free_attendees) = 'array' AND attendees @> free_attendees),
  ADD COLUMN IF NOT EXISTS free_attendee_count integer
    CHECK (free_attendee_count BETWEEN jsonb_array_length(free_attendees) AND attendance_count);

CREATE TABLE IF NOT EXISTS ledger_access_sessions (
  token_hash text PRIMARY KEY,
  expires_at timestamptz NOT NULL
);

CREATE TABLE IF NOT EXISTS ledger_login_limits (
  client_key text PRIMARY KEY,
  attempts integer NOT NULL,
  expires_at timestamptz NOT NULL
);

CREATE TABLE IF NOT EXISTS ledger_month_notes (
  month_start date PRIMARY KEY CHECK (extract(day from month_start) = 1),
  note text NOT NULL CHECK (length(btrim(note)) > 0)
);

ALTER TABLE ledger_month_notes
  ADD COLUMN IF NOT EXISTS expense_amount integer NOT NULL DEFAULT 0 CHECK (expense_amount >= 0);

ALTER TABLE ledger_sessions
  ADD COLUMN IF NOT EXISTS attendee_group_sizes jsonb NOT NULL DEFAULT '{}'::jsonb
  CHECK (jsonb_typeof(attendee_group_sizes) = 'object');

ALTER TABLE ledger_sessions
  ADD COLUMN IF NOT EXISTS poll_votes jsonb CHECK (jsonb_typeof(poll_votes) = 'object');
