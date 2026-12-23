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

-- Metadatos de importación privados. No se guarda el PDF.
CREATE TABLE IF NOT EXISTS club_sheet_checks (
  game_id text PRIMARY KEY,
  meta jsonb NOT NULL,
  checked_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP
);
REVOKE ALL ON club_sheet_checks FROM PUBLIC;

-- Grafo de equivalencias de la plantilla y la temporada. No altera club_reports.
CREATE TABLE IF NOT EXISTS club_player_links (
  team_key text PRIMARY KEY,
  revision integer NOT NULL CHECK (revision > 0),
  links jsonb NOT NULL CHECK (jsonb_typeof(links)='array'),
  updated_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP
);
REVOKE ALL ON club_player_links FROM PUBLIC;

-- Noticias editables. La agenda y las actas se sincronizan por separado.
CREATE TABLE IF NOT EXISTS club_news (
  id text PRIMARY KEY,
  revision integer NOT NULL CHECK (revision > 0),
  draft jsonb,
  live jsonb,
  archived boolean NOT NULL DEFAULT false,
  updated_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CHECK (draft IS NOT NULL OR live IS NOT NULL)
);
REVOKE ALL ON club_news FROM PUBLIC;
