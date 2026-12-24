-- El portal no guarda los códigos de acceso ni las credenciales de Neon Auth.
CREATE TABLE IF NOT EXISTS club_sessions (
  fingerprint text PRIMARY KEY,
  account text NOT NULL,
  expires_at timestamptz NOT NULL
);
CREATE TABLE IF NOT EXISTS club_code_limits (
  account text PRIMARY KEY,
  sent_at timestamptz NOT NULL
);
CREATE TABLE IF NOT EXISTS club_media (
  id text PRIMARY KEY,
  mime text NOT NULL CHECK (mime IN ('image/webp','image/jpeg')),
  image bytea NOT NULL CHECK (octet_length(image) BETWEEN 32 AND 1600000),
  created_at timestamptz NOT NULL DEFAULT now()
);
REVOKE ALL ON club_sessions, club_code_limits, club_media FROM PUBLIC;
