CREATE TABLE IF NOT EXISTS club_calendar (
  season text PRIMARY KEY,
  updated_at timestamptz NOT NULL,
  data jsonb NOT NULL CHECK (jsonb_typeof(data->'games') = 'array')
);
CREATE TABLE IF NOT EXISTS club_reports (
  game_id text PRIMARY KEY,
  revision integer NOT NULL DEFAULT 1,
  data jsonb NOT NULL CHECK (jsonb_typeof(data->'players') = 'array'),
  updated_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP
);
REVOKE ALL ON club_calendar, club_reports FROM PUBLIC;
