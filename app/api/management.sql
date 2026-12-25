-- Ampliación aditiva del portal. Solo la función acceso utiliza estas tablas.
CREATE TABLE IF NOT EXISTS club_versions (
  section text NOT NULL,
  revision integer NOT NULL CHECK (revision>0),
  action text NOT NULL CHECK (action IN ('draft','publish','cancel')),
  page jsonb NOT NULL,
  resources text[] NOT NULL DEFAULT '{}',
  starts text NOT NULL DEFAULT '',
  cancelled boolean NOT NULL DEFAULT false,
  author text NOT NULL,
  saved_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(section,revision)
);
CREATE INDEX IF NOT EXISTS club_versions_active ON club_versions(section,revision DESC)
  WHERE action='publish' AND NOT cancelled;
CREATE TABLE IF NOT EXISTS club_files (
  id text PRIMARY KEY, section text NOT NULL, mime text NOT NULL,
  bytes bytea NOT NULL CHECK (octet_length(bytes) BETWEEN 32 AND 8388608),
  uploaded_at timestamptz NOT NULL DEFAULT now(),
  CHECK (mime IN ('application/pdf','image/webp','image/jpeg'))
);
CREATE TABLE IF NOT EXISTS club_grants (
  account text PRIMARY KEY, role text NOT NULL, teams text[] NOT NULL DEFAULT '{}',
  revision integer NOT NULL CHECK (revision>0), changed_by text NOT NULL, changed_at timestamptz NOT NULL DEFAULT now(),
  CHECK (role IN ('direction','office','communication','coach','art','none'))
);
REVOKE ALL ON club_versions, club_files, club_grants FROM PUBLIC;
