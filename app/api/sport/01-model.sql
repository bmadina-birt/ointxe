-- Migración única desde operations.sql. Aplicar 01 a 05 en una transacción.
ALTER SCHEMA sport RENAME TO sport_v1;
CREATE SCHEMA sport;
REVOKE ALL ON SCHEMA sport FROM PUBLIC;

CREATE TABLE sport.clubs (
  club_id text PRIMARY KEY CHECK (club_id ~ '^[a-z0-9-]+$'),
  name text NOT NULL CHECK (btrim(name)<>'')
);
CREATE TABLE sport.seasons (
  club_id text REFERENCES sport.clubs, season text CHECK (season ~ '^[0-9]{4}/[0-9]{2}$'
    AND (left(season,4)::int+1)%100=right(season,2)::int),
  updated_at timestamptz NOT NULL, source_timestamp text NOT NULL, format_version int NOT NULL,
  PRIMARY KEY (club_id,season)
);
CREATE TABLE sport.teams (
  club_id text, season text, team_id text CHECK(team_id<>''),
  name text NOT NULL, category text NOT NULL, pilot boolean NOT NULL DEFAULT false,
  PRIMARY KEY (club_id,season,team_id),
  FOREIGN KEY (club_id,season) REFERENCES sport.seasons
);
CREATE TABLE sport.competitions (
  club_id text, season text, competition_id text, name text NOT NULL,
  organizer text NOT NULL, cup text NOT NULL, url text NOT NULL,
  PRIMARY KEY (club_id,season,competition_id),
  FOREIGN KEY (club_id,season) REFERENCES sport.seasons
);
CREATE TABLE sport.rules (
  club_id text, season text, competition_id text, ordinal int CHECK(ordinal>0),
  title text NOT NULL, description text NOT NULL,
  PRIMARY KEY (club_id,season,competition_id,ordinal),
  FOREIGN KEY (club_id,season,competition_id) REFERENCES sport.competitions
);
CREATE TABLE sport.stages (
  club_id text, season text, stage_id text, competition_id text NOT NULL,
  name text NOT NULL, kind text NOT NULL, url text NOT NULL, source_timestamp text,
  PRIMARY KEY (club_id,season,stage_id),
  FOREIGN KEY (club_id,season,competition_id) REFERENCES sport.competitions
);
CREATE TABLE sport.entries (
  club_id text, season text, team_id text, stage_id text, ordinal int NOT NULL CHECK(ordinal>0),
  position int, played int, outlook text NOT NULL,
  PRIMARY KEY (club_id,season,team_id,stage_id), UNIQUE(club_id,season,team_id,ordinal),
  FOREIGN KEY (club_id,season,team_id) REFERENCES sport.teams,
  FOREIGN KEY (club_id,season,stage_id) REFERENCES sport.stages
);
CREATE TABLE sport.standings (
  club_id text, season text, stage_id text, ordinal int CHECK(ordinal>0),
  position int, name text NOT NULL, played int, won int, lost int,
  points_for int, points_against int, points int, team_id text, badge text,
  PRIMARY KEY (club_id,season,stage_id,ordinal),
  FOREIGN KEY (club_id,season,stage_id) REFERENCES sport.stages,
  FOREIGN KEY (club_id,season,team_id) REFERENCES sport.teams
);
CREATE TABLE sport.standing_totals (
  club_id text, season text, stage_id text, ordinal int,
  games int, points int, rebounds int, assists int, steals int, turnovers int, blocks int, rating int,
  twos int, two_attempts int, threes int, three_attempts int, free_throws int, ft_attempts int,
  PRIMARY KEY (club_id,season,stage_id,ordinal),
  FOREIGN KEY (club_id,season,stage_id,ordinal) REFERENCES sport.standings ON DELETE CASCADE
);
CREATE TABLE sport.games (
  club_id text, season text, game_id text, stage_id text NOT NULL, ordinal int NOT NULL CHECK(ordinal>0),
  game_day date NOT NULL, tipoff time, home text NOT NULL, away text NOT NULL,
  home_points int CHECK(home_points>=0), away_points int CHECK(away_points>=0),
  venue text NOT NULL, town text NOT NULL, round_label text NOT NULL,
  status text NOT NULL, source text NOT NULL, archived boolean,
  PRIMARY KEY (club_id,season,game_id), FOREIGN KEY (club_id,season,stage_id) REFERENCES sport.stages,
  CHECK ((home_points IS NULL)=(away_points IS NULL))
);
CREATE INDEX games_by_date ON sport.games(club_id,season,game_day,tipoff);
CREATE INDEX games_by_stage ON sport.games(club_id,season,stage_id);
-- Dos filas en un derbi. La clave externa que entiende el lector no es la identidad del partido.
CREATE TABLE sport.team_games (
  club_id text, season text, game_id text, team_id text, at_home boolean NOT NULL, report_key text NOT NULL,
  PRIMARY KEY (club_id,season,game_id,team_id),
  UNIQUE (club_id,season,game_id,at_home) DEFERRABLE INITIALLY DEFERRED,
  UNIQUE (club_id,season,report_key) DEFERRABLE INITIALLY DEFERRED,
  FOREIGN KEY (club_id,season,game_id) REFERENCES sport.games,
  FOREIGN KEY (club_id,season,team_id) REFERENCES sport.teams
);
CREATE INDEX team_schedule ON sport.team_games(club_id,season,team_id,game_id);

CREATE TABLE sport.reports (
  club_id text, season text, game_id text, team_id text,
  revision int NOT NULL CHECK(revision>0), updated_at timestamptz NOT NULL,
  origin text, source text, verified boolean, automatic boolean, hash text, note text, exception text,
  explicit_team boolean NOT NULL,
  PRIMARY KEY (club_id,season,game_id,team_id),
  FOREIGN KEY (club_id,season,game_id,team_id) REFERENCES sport.team_games
);
CREATE TABLE sport.periods (
  club_id text, season text, game_id text, team_id text, period int CHECK(period>0),
  home_points int NOT NULL CHECK(home_points>=0), away_points int NOT NULL CHECK(away_points>=0),
  PRIMARY KEY (club_id,season,game_id,team_id,period),
  FOREIGN KEY (club_id,season,game_id,team_id) REFERENCES sport.reports ON DELETE CASCADE
);
CREATE TABLE sport.sheet_checks (
  club_id text, season text, game_id text, team_id text, checked_at timestamptz NOT NULL,
  status text NOT NULL, source text, stamp text, hash text, etag text, modified text,
  version int, conflict int, guide jsonb, pencil jsonb,
  PRIMARY KEY (club_id,season,game_id,team_id),
  FOREIGN KEY (club_id,season,game_id,team_id) REFERENCES sport.team_games
);

-- Cada grafía nueva nace en una sola plantilla. No unir personas entre equipos por inferencia.
CREATE TABLE sport.players (
  club_id text REFERENCES sport.clubs, player_id uuid DEFAULT gen_random_uuid(),
  display_name text NOT NULL CHECK (btrim(display_name)<>''),
  PRIMARY KEY (club_id,player_id)
);
CREATE TABLE sport.roster (
  club_id text, season text, team_id text, name_key text CHECK (name_key<>''), player_id uuid NOT NULL,
  confirmed boolean NOT NULL DEFAULT false,
  PRIMARY KEY (club_id,season,team_id,name_key),
  FOREIGN KEY (club_id,season,team_id) REFERENCES sport.teams,
  FOREIGN KEY (club_id,player_id) REFERENCES sport.players
);
CREATE INDEX roster_by_player ON sport.roster(club_id,player_id,season);
CREATE TABLE sport.identity_versions (
  club_id text, season text, team_id text, revision int NOT NULL CHECK(revision>0), updated_at timestamptz NOT NULL,
  PRIMARY KEY (club_id,season,team_id),
  FOREIGN KEY (club_id,season,team_id) REFERENCES sport.teams
);
CREATE TABLE sport.player_links (
  club_id text, season text, team_id text, alias_key text, target_key text NOT NULL, ordinal int NOT NULL CHECK(ordinal>0),
  PRIMARY KEY (club_id,season,team_id,alias_key), UNIQUE (club_id,season,team_id,ordinal),
  FOREIGN KEY (club_id,season,team_id) REFERENCES sport.identity_versions,
  FOREIGN KEY (club_id,season,team_id,alias_key) REFERENCES sport.roster,
  FOREIGN KEY (club_id,season,team_id,target_key) REFERENCES sport.roster,
  CHECK(alias_key<>target_key)
);
CREATE TABLE sport.player_game_stats (
  club_id text, season text, game_id text, team_id text, line int CHECK(line>0),
  name_key text, player_name text NOT NULL, jersey text NOT NULL,
  played boolean, started boolean, points int NOT NULL CHECK(points>=0),
  fouls int CHECK(fouls BETWEEN 0 AND 5), free_throws int CHECK(free_throws>=0),
  twos int CHECK(twos>=0), threes int CHECK(threes>=0),
  PRIMARY KEY (club_id,season,game_id,team_id,line),
  UNIQUE (club_id,season,game_id,team_id,jersey),
  UNIQUE (club_id,season,game_id,team_id,name_key),
  FOREIGN KEY (club_id,season,game_id,team_id) REFERENCES sport.reports ON DELETE CASCADE,
  FOREIGN KEY (club_id,season,team_id,name_key) REFERENCES sport.roster,
  CHECK(points=free_throws+2*twos+3*threes),
  CHECK(played IS DISTINCT FROM false OR (started IS NOT TRUE AND points=0 AND coalesce(fouls,0)=0))
);
CREATE INDEX stats_by_roster ON sport.player_game_stats(club_id,season,team_id,name_key);
CREATE TABLE sport.box_scores (
  club_id text, season text, game_id text, team_id text, line int,
  seconds int, ft_attempts int, two_attempts int, three_attempts int, offensive int, defensive int,
  rebounds int, assists int, steals int, turnovers int, blocks int, against int, received int, rating int, plus_minus int,
  PRIMARY KEY (club_id,season,game_id,team_id,line),
  FOREIGN KEY (club_id,season,game_id,team_id,line) REFERENCES sport.player_game_stats ON DELETE CASCADE,
  CHECK (rebounds=offensive+defensive)
);
REVOKE ALL ON ALL TABLES IN SCHEMA sport FROM PUBLIC;
